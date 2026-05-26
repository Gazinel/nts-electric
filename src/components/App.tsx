'use client'
import { useState, useEffect, useRef, useCallback } from 'react'
import { supabase, jobCode, totalCost, profitAmount, remaining } from '../lib/supabase'
import type { Job, Technician, Part, JobHistory } from '../lib/supabase'

// ── CONSTANTS ──
const STATUS_LABELS: Record<string, string> = {
  queue:'คิวในร้าน', pending:'รอส่ง(นอก)', assigned:'รอช่างรับ',
  accepted:'รับงานแล้ว', checking:'กำลังเช็ค', waitingParts:'รออะไหล่',
  returned:'คืนเครื่อง', done:'เสร็จแล้ว'
}
const STATUS_COLORS: Record<string, string> = {
  queue:'#f97316', pending:'#f59e0b', assigned:'#3b82f6',
  accepted:'#8b5cf6', checking:'#06b6d4', waitingParts:'#ec4899',
  returned:'#94a3b8', done:'#10b981'
}
const SYMPTOM_TEMPLATES = ['เปิดไม่ติด','ไม่เย็น','เสียงดังผิดปกติ','รีโมทใช้ไม่ได้','น้ำหยด/รั่ว','ไฟกะพริบ','จอไม่ติด','ชาร์จไม่เข้า','ร้อนผิดปกติ','ทำงานช้า/ค้าง','ไม่มีเสียง','ภาพผิดปกติ']

function fmtDate(iso?: string) { if(!iso) return ''; return new Date(iso).toLocaleDateString('th-TH',{day:'2-digit',month:'2-digit',year:'numeric'}) }
function fmtDT(iso?: string) { if(!iso) return ''; return new Date(iso).toLocaleString('th-TH',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'}) }
function today() { return new Date().toISOString().slice(0,10) }
function hoursAgo(iso?: string) { if(!iso) return 0; return (Date.now() - new Date(iso).getTime()) / 3600000 }

// ── THEME ──
const DARK = { bg:'#0f172a',card:'#1e293b',border:'#334155',text:'#e2e8f0',muted:'#64748b',sub:'#94a3b8',header:'linear-gradient(135deg,#1e3a5f,#0f172a)',input:'#0f172a',btnSec:'#1e293b',navActive:'#1e40af',navTxt:'#93c5fd' }
const LIGHT = { bg:'#f1f5f9',card:'#ffffff',border:'#e2e8f0',text:'#1e293b',muted:'#94a3b8',sub:'#64748b',header:'linear-gradient(135deg,#1d4ed8,#2563eb)',input:'#f8fafc',btnSec:'#e2e8f0',navActive:'#2563eb',navTxt:'#ffffff' }

export default function App() {
  // ── AUTH ──
  const [role, setRole] = useState<'admin'|'tech'|''>('')
  const [myName, setMyName] = useState('')
  const [loginView, setLoginView] = useState<'choose'|'admin'|'tech'>('choose')
  const [pinInput, setPinInput] = useState('')
  const [nameInput, setNameInput] = useState('')

  // ── DATA ──
  const [jobs, setJobs] = useState<Job[]>([])
  const [techs, setTechs] = useState<Technician[]>([])
  const [parts, setParts] = useState<Part[]>([])
  const [loading, setLoading] = useState(false)

  // ── UI ──
  const [darkMode, setDarkMode] = useState(true)
  const [view, setView] = useState('jobs')
  const [selJob, setSelJob] = useState<Job | null>(null)
  const [fStatus, setFStatus] = useState('all')
  const [fType, setFType] = useState('all')
  const [search, setSearch] = useState('')
  const [statsRange, setStatsRange] = useState('month')
  const [statsDay, setStatsDay] = useState(today())
  const [toast, setToast] = useState<{msg:string,color:string}|null>(null)
  const [histSearch, setHistSearch] = useState('')
  const [editMode, setEditMode] = useState(false)
  const [returnReason, setReturnReason] = useState('ลูกค้าไม่ซ่อม')
  const [showSignPad, setShowSignPad] = useState(false)
  const [showQR, setShowQR] = useState<Job|null>(null)
  const [staleHours, setStaleHours] = useState(24)
  const [notifyEnabled, setNotifyEnabled] = useState(true)
  const [lineToken, setLineToken] = useState('')
  const [custHistoryPhone, setCustHistoryPhone] = useState<string|null>(null)
  const [scanLoading, setScanLoading] = useState(false)
  const [newTech, setNewTech] = useState('')
  const [newPart, setNewPart] = useState({name:'',stock:'',unit:'ชิ้น',price:'',cost:''})
  const [noteInput, setNoteInput] = useState('')
  const [newPinFor, setNewPinFor] = useState('')
  const [confirmPin, setConfirmPin] = useState('')

  const signRef = useRef<HTMLCanvasElement>(null)
  const isDrawing = useRef(false)
  const scanFileRef = useRef<HTMLInputElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  const EF = { customer_name:'',phone:'',address:'',appliance:'',brand:'',model:'',serial_number:'',warranty:'' as 'in'|'out'|'',job_type:'inshop' as 'inshop'|'onsite',symptom:'',appointment_date:'',appointment_note:'',photos:[] as string[],deposit:'',payment_method:'cash' as 'cash'|'transfer' }
  const [form, setForm] = useState({ ...EF })
  const [editForm, setEditForm] = useState<Partial<typeof EF>>({})
  const [rf, setRf] = useState({ issue:'',partsText:'',laborCost:'',partsCost:'',costPrice:'',closedBy:'',deposit:'',paymentMethod:'cash' as 'cash'|'transfer' })

  const T = darkMode ? DARK : LIGHT
  const IS: React.CSSProperties = { width:'100%',padding:'10px 12px',background:T.input,border:'1px solid '+T.border,borderRadius:8,color:T.text,fontSize:14,fontFamily:"'Sarabun',sans-serif",boxSizing:'border-box',outline:'none' }

  // ── TOAST ──
  const toast_ = useCallback((msg: string, color = '#10b981') => {
    setToast({ msg, color })
    setTimeout(() => setToast(null), 3000)
  }, [])

  // ── LOAD DATA ──
  const loadJobs = useCallback(async () => {
    const { data } = await supabase.from('jobs').select('*, job_history(*)').order('id', { ascending: false })
    if (data) setJobs(data as Job[])
  }, [])

  const loadTechs = useCallback(async () => {
    const { data } = await supabase.from('technicians').select('*').eq('active', true).order('name')
    if (data) setTechs(data as Technician[])
  }, [])

  const loadParts = useCallback(async () => {
    const { data } = await supabase.from('parts').select('*').eq('active', true).order('name')
    if (data) setParts(data as Part[])
  }, [])

  useEffect(() => {
    loadTechs()
    loadParts()
  }, [])

  useEffect(() => {
    if (!role) return
    loadJobs()
    // Real-time subscription
    const channel = supabase.channel('jobs-realtime')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'jobs' }, () => loadJobs())
      .subscribe()
    return () => { supabase.removeChannel(channel) }
  }, [role])

  // ── LINE NOTIFY ──
  const sendLine = useCallback(async (msg: string) => {
    if (!lineToken) return
    try {
      await fetch('/api/line-notify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: lineToken, message: msg })
      })
    } catch (e) {}
  }, [lineToken])

  // ── ADD HISTORY ──
  const addHistory = async (jobId: number, action: string) => {
    await supabase.from('job_history').insert({ job_id: jobId, action, actor: myName || role })
  }

  // ── JOB ACTIONS ──
  const createJob = async () => {
    if (!form.customer_name || !form.phone || !form.appliance) return toast_('กรุณากรอกข้อมูลที่จำเป็น', '#ef4444')
    setLoading(true)
    const initStatus = form.job_type === 'inshop' ? 'queue' : 'pending'
    const { data, error } = await supabase.from('jobs').insert({
      customer_name: form.customer_name, phone: form.phone, address: form.address,
      appliance: form.appliance, brand: form.brand, model: form.model,
      serial_number: form.serial_number, warranty: form.warranty || null,
      job_type: form.job_type, symptom: form.symptom,
      appointment_date: form.appointment_date || null, appointment_note: form.appointment_note,
      photos: form.photos, status: initStatus,
      deposit: parseFloat(form.deposit) || 0, payment_method: form.payment_method,
      labor_cost: 0, parts_cost: 0, cost_price: 0
    }).select().single()
    if (data) {
      await addHistory(data.id, 'เปิด Job ' + jobCode(data.id) + ' โดย ' + (myName || role))
      await loadJobs()
      setForm({ ...EF })
      setView('jobs')
      toast_('เปิด ' + jobCode(data.id) + ' สำเร็จ!')
    } else toast_('เกิดข้อผิดพลาด: ' + error?.message, '#ef4444')
    setLoading(false)
  }

  const updateJobStatus = async (jobId: number, patch: Partial<Job>, histMsg: string) => {
    await supabase.from('jobs').update({ ...patch, updated_at: new Date().toISOString() }).eq('id', jobId)
    await addHistory(jobId, histMsg)
    await loadJobs()
  }

  const assignJob = async (jobId: number, tech: string) => {
    await updateJobStatus(jobId, { status: 'assigned', assigned_to: tech }, 'ส่งงานให้ ' + tech)
    toast_('ส่งงานให้ ' + tech)
    await sendLine('📨 งานใหม่ ' + jobCode(jobId) + '\nส่งงานให้ ' + tech)
  }

  const acceptJob = async (jobId: number) => {
    await updateJobStatus(jobId, { status: 'accepted' }, myName + ' รับงาน')
    toast_('รับงานแล้ว!')
  }

  const selfAssign = async (jobId: number) => {
    await updateJobStatus(jobId, { status: 'checking', assigned_to: myName }, 'รับและเริ่มเช็คโดย ' + myName)
    toast_('รับงานแล้ว! 🔧')
  }

  const startCheck = async (jobId: number) => {
    await updateJobStatus(jobId, { status: 'checking' }, 'เริ่มเช็คเครื่อง')
  }

  const setWaiting = async (jobId: number) => {
    await updateJobStatus(jobId, { status: 'waitingParts' }, 'รออะไหล่')
    toast_('บันทึก: รออะไหล่', '#ec4899')
  }

  const resumeCheck = async (jobId: number) => {
    await updateJobStatus(jobId, { status: 'checking' }, 'ได้รับอะไหล่แล้ว')
    toast_('กลับมาเช็คเครื่อง')
  }

  const returnMachine = async (jobId: number, reason: string) => {
    const job = jobs.find(j => j.id === jobId)
    await updateJobStatus(jobId, { status: 'returned', return_reason: reason, done_at: new Date().toISOString() }, 'คืนเครื่อง: ' + reason)
    toast_('คืนเครื่องแล้ว', '#94a3b8')
    if (job) await sendLine('↩️ คืนเครื่อง\n' + jobCode(jobId) + ' - ' + job.customer_name + '\nเหตุผล: ' + reason)
  }

  const completeJob = async (jobId: number) => {
    if (!rf.issue) return toast_('กรุณาระบุผลการซ่อม', '#ef4444')
    if (!rf.closedBy) return toast_('กรุณาเลือกช่างที่ปิด Job', '#ef4444')
    const job = jobs.find(j => j.id === jobId)
    const lc = parseFloat(rf.laborCost) || 0
    const pc = parseFloat(rf.partsCost) || 0
    const dep = parseFloat(rf.deposit) || (job?.deposit || 0)
    await updateJobStatus(jobId, {
      status: 'done', issue: rf.issue, parts_text: rf.partsText,
      labor_cost: lc, parts_cost: pc, cost_price: parseFloat(rf.costPrice) || 0,
      closed_by: rf.closedBy, deposit: dep, payment_method: rf.paymentMethod,
      done_at: new Date().toISOString()
    }, 'ปิดงานโดย ' + rf.closedBy)
    setRf({ issue:'',partsText:'',laborCost:'',partsCost:'',costPrice:'',closedBy:'',deposit:'',paymentMethod:'cash' })
    setView('jobs')
    toast_('ปิดงานสำเร็จ! ✅')
    if (job) {
      const total = lc + pc
      const unpaid = Math.max(0, total - dep)
      await sendLine(`✅ ซ่อมเสร็จแล้ว!\n${jobCode(jobId)} - ${job.customer_name}\n📞 ${job.phone}\n🔧 ${rf.issue}\n💰 รวม: ${total.toLocaleString()} บาท${dep > 0 ? `\n💳 มัดจำ: ${dep.toLocaleString()} บาท\n🔴 ค้างจ่าย: ${unpaid.toLocaleString()} บาท` : ''}\nช่าง: ${rf.closedBy}`)
    }
  }

  const quickClose = async (jobId: number) => {
    const j = jobs.find(x => x.id === jobId)
    if (!j) return
    await updateJobStatus(jobId, { status: 'done', issue: j.issue || 'ซ่อมเสร็จแล้ว', closed_by: j.assigned_to || myName || 'ไม่ระบุ', done_at: new Date().toISOString() }, 'ปิดงานด่วน')
    toast_('ปิดงานด่วน ✅')
  }

  const deleteJob = async (id: number) => {
    await supabase.from('job_history').delete().eq('job_id', id)
    await supabase.from('jobs').delete().eq('id', id)
    await loadJobs()
    setView('jobs')
    toast_('ลบ Job แล้ว', '#f59e0b')
  }

  const saveEdit = async (jobId: number) => {
    await supabase.from('jobs').update({ ...editForm, updated_at: new Date().toISOString() }).eq('id', jobId)
    await addHistory(jobId, 'แก้ไขข้อมูล Job')
    await loadJobs()
    setEditMode(false)
    toast_('บันทึกการแก้ไขแล้ว!')
  }

  const addNote = async (jobId: number, note: string) => {
    if (!note.trim()) return
    const job = jobs.find(j => j.id === jobId)
    const existingNotes = job?.notes || ''
    const newNotes = existingNotes + `\n[${fmtDT(new Date().toISOString())}] ${myName || role}: ${note}`
    await supabase.from('jobs').update({ notes: newNotes, updated_at: new Date().toISOString() }).eq('id', jobId)
    await addHistory(jobId, 'เพิ่มหมายเหตุ')
    await loadJobs()
    setNoteInput('')
    toast_('บันทึกหมายเหตุแล้ว')
  }

  const saveSign = async (jobId: number) => {
    const c = signRef.current; if (!c) return
    await supabase.from('jobs').update({ customer_signature: c.toDataURL(), received_at: new Date().toISOString(), updated_at: new Date().toISOString() }).eq('id', jobId)
    await addHistory(jobId, 'ลูกค้าเซ็นรับเครื่อง')
    await loadJobs()
    setShowSignPad(false)
    toast_('บันทึกลายเซ็นแล้ว ✅')
  }

  const addPhoto = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0]; if (!f) return
    const r = new FileReader()
    r.onload = ev => setForm(x => ({ ...x, photos: [...x.photos, ev.target?.result as string] }))
    r.readAsDataURL(f)
  }

  const openDetail = (job: Job) => {
    setSelJob(job)
    setRf({ issue: job.issue||'', partsText: job.parts_text||'', laborCost: job.labor_cost?.toString()||'', partsCost: job.parts_cost?.toString()||'', costPrice: job.cost_price?.toString()||'', closedBy: job.closed_by||'', deposit: job.deposit?.toString()||'', paymentMethod: job.payment_method||'cash' })
    setEditMode(false); setShowSignPad(false); setShowQR(null); setNoteInput(''); setView('detail')
  }

  // ── SCAN LABEL (AI) ──
  const scanLabel = async (file: File) => {
    setScanLoading(true)
    try {
      const reader = new FileReader()
      reader.onload = async (ev) => {
        const b64 = (ev.target?.result as string).split(',')[1]
        const resp = await fetch('https://api.anthropic.com/v1/messages', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            model: 'claude-sonnet-4-20250514', max_tokens: 500,
            messages: [{ role: 'user', content: [
              { type: 'image', source: { type: 'base64', media_type: file.type, data: b64 } },
              { type: 'text', text: 'อ่านป้ายสเปคเครื่องใช้ไฟฟ้าจากรูปนี้ ตอบเป็น JSON เท่านั้น format: {"brand":"","model":"","serialNumber":"","appliance":""} ถ้าไม่พบให้ใส่ empty string' }
            ]}]
          })
        })
        const data = await resp.json()
        const text = data.content?.[0]?.text || '{}'
        const info = JSON.parse(text.replace(/```json|```/g, '').trim())
        setForm(f => ({ ...f, brand: info.brand || f.brand, model: info.model || f.model, serial_number: info.serialNumber || f.serial_number, appliance: info.appliance || f.appliance }))
        toast_('สแกนป้ายสำเร็จ! ✅')
      }
      reader.readAsDataURL(file)
    } catch (e) { toast_('สแกนไม่สำเร็จ ลองใหม่', '#ef4444') }
    finally { setScanLoading(false) }
  }

  // ── PRINT BILL ──
  const printBill = (job: Job) => {
    const tc = totalCost(job); const dep = job.deposit || 0; const unpaid = Math.max(0, tc - dep)
    const L: string[] = []
    L.push(`<!DOCTYPE html><html><head><meta charset='utf-8'><title>${jobCode(job.id)}</title>`)
    L.push(`<style>body{font-family:sans-serif;padding:20px;font-size:13px;max-width:400px;margin:0 auto}h2{text-align:center}table{width:100%;border-collapse:collapse}td{padding:5px 0;vertical-align:top}.r{text-align:right}hr{margin:8px 0;border:none;border-top:1px dashed #ccc}.big{font-size:16px;font-weight:bold}.c{text-align:center}.g{color:#666}.s{font-size:11px}.red{color:#e53e3e;font-weight:bold}</style></head><body>`)
    L.push(`<h2>🔧 NTS ELECTRIC</h2><p class='c g s'>${jobCode(job.id)} · ${fmtDate(job.created_at)} · ${job.job_type === 'onsite' ? '🚗 นอกร้าน' : '🏪 ในร้าน'}</p><hr>`)
    L.push(`<table><tr><td>ลูกค้า</td><td class='r'><b>${job.customer_name}</b></td></tr><tr><td>เบอร์</td><td class='r'>${job.phone}</td></tr><tr><td>ที่อยู่</td><td class='r'>${job.address || '-'}</td></tr></table><hr>`)
    L.push(`<table><tr><td>เครื่อง</td><td class='r'>${job.appliance}</td></tr><tr><td>ยี่ห้อ/รุ่น</td><td class='r'>${job.brand || ''} ${job.model || ''}</td></tr><tr><td>S/N</td><td class='r'>${job.serial_number || '-'}</td></tr><tr><td>ประกัน</td><td class='r'>${job.warranty === 'in' ? '🛡 ในประกัน' : '💳 นอกประกัน'}</td></tr></table>`)
    if (job.symptom) L.push(`<hr><b>อาการที่แจ้ง:</b><p style='margin:4px 0'>${job.symptom}</p>`)
    if (job.status === 'done') {
      L.push(`<hr><b>ผลการซ่อม:</b><p style='margin:4px 0'>${job.issue || '-'}</p><b>อะไหล่/วัสดุ:</b><p style='margin:4px 0'>${job.parts_text || '-'}</p><hr>`)
      L.push(`<table><tr><td>ค่าแรง</td><td class='r'>${(job.labor_cost || 0).toLocaleString()} บาท</td></tr><tr><td>ค่าอะไหล่</td><td class='r'>${(job.parts_cost || 0).toLocaleString()} บาท</td></tr></table><hr>`)
      L.push(`<table><tr><td class='big'>รวมทั้งหมด</td><td class='r big'>${tc.toLocaleString()} บาท</td></tr></table>`)
      L.push(`<p class='s g' style='margin-top:8px'>ชำระด้วย: ${job.payment_method === 'transfer' ? '📱 เงินโอน' : '💵 เงินสด'}</p>`)
      if (dep > 0) L.push(`<table><tr><td>มัดจำแล้ว</td><td class='r'>${dep.toLocaleString()} บาท</td></tr><tr><td class='red'>ค้างจ่าย</td><td class='r red'>${unpaid.toLocaleString()} บาท</td></tr></table>`)
      L.push(`<p class='s g'>ช่าง: ${job.closed_by || '-'} · ${fmtDate(job.done_at)}</p>`)
      if (job.customer_signature) L.push(`<hr><b>ลายเซ็นลูกค้า:</b><br><img src='${job.customer_signature}' style='max-width:200px;border:1px solid #ccc;border-radius:6px;margin-top:4px'/><p class='s g'>รับเครื่อง: ${fmtDT(job.received_at)}</p>`)
      else L.push(`<hr><p style='font-size:12px'>ลายเซ็นลูกค้า: <span style='display:inline-block;width:150px;height:36px;border:1px solid #ccc;border-radius:4px'></span></p>`)
    } else {
      L.push(`<hr><table><tr><td>ค่าแรง</td><td class='r'>___________ บาท</td></tr><tr><td>ค่าอะไหล่</td><td class='r'>___________ บาท</td></tr><tr><td class='big'>รวม</td><td class='r big'>___________ บาท</td></tr></table>`)
      L.push(`<p style='font-size:12px;margin-top:12px'>ผลการซ่อม: ___________________________________</p><p style='font-size:12px'>ช่าง: ________________ วันที่: ___________</p><p style='font-size:12px;margin-top:16px'>ลายเซ็นลูกค้า: _______________</p>`)
    }
    L.push(`<p class='c g s' style='margin-top:20px'>ขอบคุณที่ใช้บริการ NTS ELECTRIC</p><script>window.onload=function(){window.print()}<\/script></body></html>`)
    const w = window.open('', '_blank', 'width=450,height=750'); if (w) { w.document.write(L.join('\n')); w.document.close() }
  }

  // ── EXPORT CSV ──
  const exportCSV = () => {
    const rows = [['Job','วันที่','ลูกค้า','เบอร์','ประเภท','เครื่อง','ยี่ห้อ','รุ่น','S/N','ประกัน','อาการ','ผลซ่อม','ค่าแรง','ค่าอะไหล่','ต้นทุน','กำไร','มัดจำ','ค้างจ่าย','ชำระด้วย','ช่าง','สถานะ']]
    jobs.forEach(j => rows.push([jobCode(j.id), fmtDate(j.created_at), j.customer_name, j.phone, j.job_type === 'inshop' ? 'ในร้าน' : 'นอกร้าน', j.appliance, j.brand||'', j.model||'', j.serial_number||'', j.warranty === 'in' ? 'ในประกัน' : 'นอกประกัน', j.symptom||'', j.issue||'', j.labor_cost||0, j.parts_cost||0, j.cost_price||0, profitAmount(j), j.deposit||0, remaining(j), j.payment_method === 'transfer' ? 'เงินโอน' : 'เงินสด', j.closed_by||'', STATUS_LABELS[j.status]||j.status] as string[]))
    const csv = rows.map(r => r.map(x => `"${String(x).replace(/"/g, '""')}"`).join(',')).join('\n')
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = `NTS_${today()}.csv`; a.click()
    toast_('Export CSV สำเร็จ! 📊')
  }

  // ── SIGN PAD ──
  const getXY = (e: React.MouseEvent|React.TouchEvent, rect: DOMRect): [number,number] => {
    const t = 'touches' in e ? e.touches[0] : e; return [t.clientX - rect.left, t.clientY - rect.top]
  }
  const startDraw = (e: React.MouseEvent|React.TouchEvent) => {
    isDrawing.current = true; const c = signRef.current; if (!c) return
    const r = c.getBoundingClientRect(); const [x,y] = getXY(e, r)
    const ctx = c.getContext('2d')!; ctx.beginPath(); ctx.moveTo(x, y)
  }
  const draw = (e: React.MouseEvent|React.TouchEvent) => {
    if (!isDrawing.current) return; e.preventDefault()
    const c = signRef.current; if (!c) return
    const r = c.getBoundingClientRect(); const [x,y] = getXY(e, r)
    const ctx = c.getContext('2d')!; ctx.lineWidth = 2; ctx.lineCap = 'round'; ctx.strokeStyle = '#111'; ctx.lineTo(x,y); ctx.stroke()
  }
  const endDraw = () => { isDrawing.current = false }
  const clearSign = () => { const c = signRef.current; if (c) c.getContext('2d')?.clearRect(0, 0, c.width, c.height) }

  // ── FILTERS ──
  const filtJobs = jobs.filter(j => {
    if (fStatus !== 'all' && j.status !== fStatus) return false
    if (fType !== 'all' && j.job_type !== fType) return false
    const q = search.toLowerCase()
    return !q || j.customer_name?.toLowerCase().includes(q) || j.phone?.includes(q) || j.appliance?.toLowerCase().includes(q) || jobCode(j.id).toLowerCase().includes(q)
  })

  // ── STATS ──
  const now = new Date()
  const sJobs = jobs.filter(j => {
    if (j.status !== 'done') return false
    const d = new Date(j.done_at || j.created_at)
    if (statsRange === 'day') return fmtDate(j.done_at) === fmtDate(new Date(statsDay).toISOString())
    if (statsRange === 'week') return (now.getTime() - d.getTime()) < 7 * 86400000
    if (statsRange === 'month') return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear()
    return d.getFullYear() === now.getFullYear()
  })

  const chartData = (() => {
    const days = []
    for (let i = 6; i >= 0; i--) {
      const d = new Date(); d.setDate(d.getDate() - i)
      const lbl = d.toLocaleDateString('th-TH', { day:'2-digit', month:'2-digit' })
      const dj = jobs.filter(j => j.status === 'done' && new Date(j.done_at || j.created_at).toDateString() === d.toDateString())
      days.push({ label: lbl, rev: dj.reduce((s,j) => s + totalCost(j), 0), count: dj.length })
    }
    return days
  })()
  const maxRev = Math.max(...chartData.map(d => d.rev), 1)

  const histJobs = jobs.filter(j => j.status === 'done' || j.status === 'returned').filter(j => {
    const q = histSearch.toLowerCase()
    return !q || j.customer_name?.toLowerCase().includes(q) || j.phone?.includes(q) || j.appliance?.toLowerCase().includes(q) || jobCode(j.id).toLowerCase().includes(q)
  }).sort((a,b) => new Date(b.done_at||b.created_at).getTime() - new Date(a.done_at||a.created_at).getTime())

  const staleJobs = jobs.filter(j => !['done','returned','queue'].includes(j.status) && hoursAgo(j.updated_at || j.created_at) > staleHours)
  const pendingN = jobs.filter(j => j.status === 'pending').length
  const techStats = techs.map(t => {
    const done = jobs.filter(j => j.closed_by === t.name && j.status === 'done')
    const rev = done.reduce((s,j) => s + totalCost(j), 0)
    const times = done.filter(j => j.created_at && j.done_at).map(j => (new Date(j.done_at!).getTime() - new Date(j.created_at).getTime()) / 3600000)
    const avg = times.length ? (times.reduce((a,b) => a+b, 0) / times.length).toFixed(1) : '—'
    return { name: t.name, done: done.length, rev, avg }
  })
  const custHistory = (phone: string) => jobs.filter(j => j.phone === phone).sort((a,b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())

  // ── ADMIN LOGIN ──
  const loginAdmin = async () => {
    const admin = techs.find(t => t.role === 'admin' && t.pin === pinInput)
    if (admin) { setRole('admin'); setMyName(admin.name); setPinInput('') }
    else toast_('PIN ไม่ถูกต้อง', '#ef4444')
  }

  const loginTech = () => {
    if (!nameInput) return toast_('กรุณาเลือกชื่อ', '#ef4444')
    setRole('tech'); setMyName(nameInput)
  }

  // ── ADMIN ADD TECH ──
  const addTech = async () => {
    if (!newTech.trim()) return
    await supabase.from('technicians').insert({ name: newTech.trim(), pin: '0000', role: 'tech' })
    await loadTechs()
    setNewTech('')
    toast_('เพิ่มช่างแล้ว! (PIN เริ่มต้น: 0000)')
  }

  const deleteTech = async (id: string) => {
    await supabase.from('technicians').update({ active: false }).eq('id', id)
    await loadTechs()
    toast_('ลบช่างแล้ว', '#f59e0b')
  }

  const addPart = async () => {
    if (!newPart.name) return toast_('กรอกชื่ออะไหล่', '#ef4444')
    await supabase.from('parts').insert({ name: newPart.name, stock: parseInt(newPart.stock)||0, unit: newPart.unit||'ชิ้น', price: parseFloat(newPart.price)||0, cost: parseFloat(newPart.cost)||0 })
    await loadParts()
    setNewPart({ name:'',stock:'',unit:'ชิ้น',price:'',cost:'' })
    toast_('เพิ่มอะไหล่แล้ว!')
  }

  const updatePartStock = async (id: string, delta: number, current: number) => {
    await supabase.from('parts').update({ stock: Math.max(0, current + delta) }).eq('id', id)
    await loadParts()
  }

  // ── STYLE HELPERS ──
  const AB = (c: string): React.CSSProperties => ({ width:'100%', padding:'11px', background:c+'22', border:'1px solid '+c+'44', borderRadius:10, color:c, cursor:'pointer', fontFamily:"'Sarabun',sans-serif", fontSize:14, fontWeight:700, marginBottom:6, display:'block' as const })
  const BB = (): React.CSSProperties => ({ padding:'8px 14px', background:T.btnSec, border:'1px solid '+T.border, borderRadius:8, color:T.sub, cursor:'pointer', fontFamily:"'Sarabun',sans-serif", fontSize:13 })

  const ADMIN_NAV = [{id:'jobs',icon:'📋',tip:'งาน'},{id:'inshop',icon:'🏪',tip:'ในร้าน'},{id:'technician',icon:'🚗',tip:'ส่งงานนอก'},{id:'new',icon:'➕',tip:'เปิด Job'},{id:'stats',icon:'📊',tip:'รายได้'},{id:'history',icon:'🗂',tip:'ประวัติ'},{id:'appointments',icon:'📅',tip:'นัดหมาย'},{id:'inventory',icon:'📦',tip:'คลัง'},{id:'settings',icon:'⚙️',tip:'ตั้งค่า'}]
  const TECH_NAV = [{id:'myjobs',icon:'📋',tip:'งานของฉัน'},{id:'history',icon:'🗂',tip:'ประวัติ'}]
  const NAV = role === 'admin' ? ADMIN_NAV : TECH_NAV

  // ── Sec / IR / Fld components ──
  const Sec = ({ title, children }: { title: string, children: React.ReactNode }) => (
    <div style={{ background:T.card, borderRadius:12, padding:'14px', marginBottom:12, border:'1px solid '+T.border }}>
      <div style={{ fontSize:11, color:T.muted, fontWeight:600, marginBottom:10, textTransform:'uppercase', letterSpacing:'0.5px' }}>{title}</div>
      <div style={{ display:'flex', flexDirection:'column', gap:8 }}>{children}</div>
    </div>
  )
  const IR = ({ label, value }: { label: string, value: string }) => (
    <div style={{ display:'flex', gap:8, fontSize:13 }}>
      <span style={{ color:T.muted, minWidth:84, flexShrink:0 }}>{label}</span>
      <span style={{ color:T.text, fontWeight:500, wordBreak:'break-word' }}>{value}</span>
    </div>
  )
  const Fld = ({ label, value, onChange, placeholder, type='text' }: { label:string,value:string,onChange:(v:string)=>void,placeholder?:string,type?:string }) => (
    <div>
      <div style={{ fontSize:12, color:T.muted, marginBottom:4 }}>{label}</div>
      <input type={type} value={value} onChange={e=>onChange(e.target.value)} placeholder={placeholder} style={IS}/>
    </div>
  )

  const JobCard = ({ job, onClick }: { job: Job, onClick: () => void }) => (
    <div onClick={onClick} style={{ background:T.card, borderRadius:14, padding:13, marginBottom:10, border:'1px solid '+T.border, cursor:'pointer' }}
      onMouseEnter={e=>(e.currentTarget.style.borderColor='#3b82f6')} onMouseLeave={e=>(e.currentTarget.style.borderColor=T.border)}>
      <div style={{ display:'flex', justifyContent:'space-between', alignItems:'flex-start', marginBottom:6 }}>
        <div>
          <div style={{ fontWeight:700, fontSize:14, color:T.text }}>
            <span style={{ color:'#3b82f6', marginRight:6 }}>{jobCode(job.id)}</span>{job.customer_name}
            <span style={{ marginLeft:6, fontSize:11, padding:'1px 6px', borderRadius:8, background:job.job_type==='onsite'?'#0ea5e922':'#f59e0b22', color:job.job_type==='onsite'?'#38bdf8':'#f59e0b' }}>{job.job_type==='onsite'?'🚗':'🏪'}</span>
          </div>
          <div style={{ fontSize:11, color:T.muted }}>{job.phone} · {fmtDate(job.created_at)}</div>
        </div>
        <div style={{ display:'flex', flexDirection:'column', alignItems:'flex-end', gap:4 }}>
          <span style={{ background:STATUS_COLORS[job.status]+'22', color:STATUS_COLORS[job.status], padding:'3px 8px', borderRadius:20, fontSize:11, fontWeight:600, border:'1px solid '+STATUS_COLORS[job.status]+'44', whiteSpace:'nowrap' }}>{STATUS_LABELS[job.status]}</span>
          {staleJobs.find(s=>s.id===job.id) && <span style={{ background:'#ef444422', color:'#f87171', padding:'2px 6px', borderRadius:10, fontSize:10 }}>⚠️ ค้างนาน</span>}
        </div>
      </div>
      <div style={{ display:'flex', gap:10, fontSize:12, color:T.sub, flexWrap:'wrap' }}>
        <span>⚡ {job.appliance}</span>{job.brand&&<span>🏷 {job.brand} {job.model}</span>}{job.warranty&&<span style={{color:job.warranty==='in'?'#10b981':'#f59e0b'}}>{job.warranty==='in'?'🛡':'💳'}</span>}
      </div>
      {job.symptom&&<div style={{fontSize:12,color:T.muted,marginTop:4}}>💬 {job.symptom}</div>}
      {job.assigned_to&&<div style={{fontSize:11,color:T.muted,marginTop:3}}>👷 {job.assigned_to}</div>}
      {job.status==='done'&&<div style={{marginTop:6,background:'#10b98122',border:'1px solid #10b98144',borderRadius:8,padding:'4px 10px',fontSize:12,color:'#10b981'}}>
        ✅ {totalCost(job).toLocaleString()} บาท · {job.closed_by}
        {job.deposit>0&&remaining(job)>0&&<span style={{marginLeft:8,color:'#f87171'}}>🔴 ค้าง {remaining(job).toLocaleString()} ฿</span>}
      </div>}
      {job.status==='returned'&&<div style={{marginTop:6,background:'#94a3b822',borderRadius:8,padding:'4px 10px',fontSize:12,color:'#94a3b8'}}>↩️ {job.return_reason}</div>}
    </div>
  )

  // ── LOGIN SCREEN ──
  if (!role) return (
    <div style={{ fontFamily:"'Sarabun',sans-serif", background:darkMode?'#0f172a':'#f1f5f9', minHeight:'100vh', display:'flex', alignItems:'center', justifyContent:'center', padding:20 }}>
      <div style={{ width:'100%', maxWidth:360 }}>
        <div style={{ textAlign:'center', marginBottom:28 }}>
          <div style={{ fontSize:48, marginBottom:8 }}>⚡</div>
          <div style={{ fontWeight:700, fontSize:24, color:darkMode?'#f1f5f9':'#1e293b' }}>NTS ELECTRIC</div>
          <div style={{ fontSize:13, color:'#64748b', marginTop:4 }}>ระบบจัดการงานช่าง</div>
        </div>
        {loginView==='choose'&&<>
          <button onClick={()=>setLoginView('admin')} style={{width:'100%',padding:16,background:'linear-gradient(135deg,#2563eb,#1d4ed8)',border:'none',borderRadius:14,color:'#fff',fontSize:16,fontWeight:700,cursor:'pointer',fontFamily:"'Sarabun',sans-serif",marginBottom:12}}>🛡 แอดมิน</button>
          <button onClick={()=>setLoginView('tech')} style={{width:'100%',padding:16,background:darkMode?'#1e293b':'#fff',border:'1px solid '+(darkMode?'#334155':'#e2e8f0'),borderRadius:14,color:darkMode?'#e2e8f0':'#1e293b',fontSize:16,fontWeight:700,cursor:'pointer',fontFamily:"'Sarabun',sans-serif"}}>👷 ช่าง</button>
          <div style={{textAlign:'center',marginTop:16}}><button onClick={()=>setDarkMode(!darkMode)} style={{background:'none',border:'none',color:'#64748b',cursor:'pointer',fontSize:13,fontFamily:"'Sarabun',sans-serif"}}>{darkMode?'☀️ Light Mode':'🌙 Dark Mode'}</button></div>
        </>}
        {loginView==='admin'&&<>
          <div style={{fontSize:13,color:'#64748b',marginBottom:8}}>รหัส PIN</div>
          <input type="password" value={pinInput} onChange={e=>setPinInput(e.target.value)} onKeyDown={e=>e.key==='Enter'&&loginAdmin()} placeholder="••••" style={{width:'100%',padding:'12px',background:darkMode?'#1e293b':'#fff',border:'1px solid '+(darkMode?'#334155':'#e2e8f0'),borderRadius:10,color:darkMode?'#e2e8f0':'#1e293b',fontSize:22,fontFamily:"'Sarabun',sans-serif",boxSizing:'border-box',outline:'none',marginBottom:10,letterSpacing:8,textAlign:'center'}}/>
          <button onClick={loginAdmin} style={{width:'100%',padding:14,background:'#2563eb',border:'none',borderRadius:12,color:'#fff',fontSize:15,fontWeight:700,cursor:'pointer',fontFamily:"'Sarabun',sans-serif",marginBottom:10}}>เข้าสู่ระบบ</button>
          <button onClick={()=>{setLoginView('choose');setPinInput('')}} style={{width:'100%',padding:10,background:'transparent',border:'none',color:'#64748b',fontSize:13,cursor:'pointer',fontFamily:"'Sarabun',sans-serif"}}>← กลับ</button>
        </>}
        {loginView==='tech'&&<>
          <div style={{fontSize:13,color:'#64748b',marginBottom:8}}>เลือกชื่อของคุณ</div>
          <select value={nameInput} onChange={e=>setNameInput(e.target.value)} style={{width:'100%',padding:'12px',background:darkMode?'#1e293b':'#fff',border:'1px solid '+(darkMode?'#334155':'#e2e8f0'),borderRadius:10,color:darkMode?'#e2e8f0':'#1e293b',fontSize:15,fontFamily:"'Sarabun',sans-serif",boxSizing:'border-box',outline:'none',marginBottom:10}}>
            <option value="">-- เลือกชื่อช่าง --</option>
            {techs.filter(t=>t.role==='tech').map(t=><option key={t.id} value={t.name}>{t.name}</option>)}
          </select>
          <button onClick={loginTech} style={{width:'100%',padding:14,background:'#8b5cf6',border:'none',borderRadius:12,color:'#fff',fontSize:15,fontWeight:700,cursor:'pointer',fontFamily:"'Sarabun',sans-serif",marginBottom:10}}>เข้าสู่ระบบ</button>
          <button onClick={()=>{setLoginView('choose');setNameInput('')}} style={{width:'100%',padding:10,background:'transparent',border:'none',color:'#64748b',fontSize:13,cursor:'pointer',fontFamily:"'Sarabun',sans-serif"}}>← กลับ</button>
        </>}
        {toast&&<div style={{marginTop:16,background:toast.color,color:'#fff',padding:'10px 16px',borderRadius:12,textAlign:'center',fontSize:14,fontWeight:600}}>{toast.msg}</div>}
      </div>
    </div>
  )

  // ── MAIN APP ──
  return (
    <div style={{ fontFamily:"'Sarabun',sans-serif", background:T.bg, minHeight:'100vh', color:T.text, transition:'background 0.3s' }}>
      {toast&&<div style={{position:'fixed',top:16,left:'50%',transform:'translateX(-50%)',background:toast.color,color:'#fff',padding:'10px 22px',borderRadius:20,zIndex:9999,fontSize:14,fontWeight:600,boxShadow:'0 4px 20px #0008',whiteSpace:'nowrap'}}>{toast.msg}</div>}

      {/* QR MODAL */}
      {showQR&&<div style={{position:'fixed',inset:0,background:'#000a',zIndex:9000,display:'flex',alignItems:'center',justifyContent:'center'}} onClick={()=>setShowQR(null)}>
        <div style={{background:'#fff',borderRadius:20,padding:24,textAlign:'center',maxWidth:260}} onClick={e=>e.stopPropagation()}>
          <div style={{fontWeight:700,fontSize:16,color:'#1e293b',marginBottom:4}}>{jobCode(showQR.id)}</div>
          <div style={{fontSize:13,color:'#64748b',marginBottom:12}}>{showQR.customer_name} · {showQR.appliance}</div>
          <img src={`https://api.qrserver.com/v1/create-qr-code/?size=160x160&data=${encodeURIComponent('NTS|'+showQR.id+'|'+showQR.customer_name+'|'+showQR.phone)}`} style={{width:160,height:160,borderRadius:10}} alt="QR"/>
          <button onClick={()=>setShowQR(null)} style={{marginTop:12,padding:'8px 20px',background:'#1e293b',border:'none',borderRadius:8,color:'#e2e8f0',cursor:'pointer',fontFamily:"'Sarabun',sans-serif",fontSize:13}}>ปิด</button>
        </div>
      </div>}

      {/* CUSTOMER HISTORY MODAL */}
      {custHistoryPhone&&<div style={{position:'fixed',inset:0,background:'#000a',zIndex:9000,display:'flex',alignItems:'flex-end',justifyContent:'center'}} onClick={()=>setCustHistoryPhone(null)}>
        <div style={{background:T.card,borderRadius:'20px 20px 0 0',padding:20,width:'100%',maxWidth:680,maxHeight:'80vh',overflowY:'auto'}} onClick={e=>e.stopPropagation()}>
          <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:14}}>
            <div><div style={{fontWeight:700,fontSize:15,color:T.text}}>📱 ประวัติลูกค้า</div><div style={{fontSize:12,color:T.muted}}>เบอร์ {custHistoryPhone} · {custHistory(custHistoryPhone).length} งาน</div></div>
            <button onClick={()=>setCustHistoryPhone(null)} style={{background:'none',border:'none',color:T.muted,cursor:'pointer',fontSize:22}}>✕</button>
          </div>
          {custHistory(custHistoryPhone).map(job=>(
            <div key={job.id} onClick={()=>{setCustHistoryPhone(null);openDetail(job)}} style={{background:T.bg,borderRadius:12,padding:12,marginBottom:8,border:'1px solid '+T.border,cursor:'pointer'}}>
              <div style={{display:'flex',justifyContent:'space-between',marginBottom:4}}>
                <div style={{fontWeight:600,fontSize:13,color:T.text}}><span style={{color:'#3b82f6',marginRight:6}}>{jobCode(job.id)}</span>{job.appliance} {job.brand}</div>
                <span style={{background:STATUS_COLORS[job.status]+'22',color:STATUS_COLORS[job.status],padding:'2px 8px',borderRadius:20,fontSize:11}}>{STATUS_LABELS[job.status]}</span>
              </div>
              <div style={{fontSize:12,color:T.muted}}>{fmtDate(job.created_at)}{job.symptom&&' · 💬 '+job.symptom}</div>
              {job.status==='done'&&<div style={{fontSize:12,color:'#10b981',marginTop:3}}>💰 {totalCost(job).toLocaleString()} บาท · 👷 {job.closed_by}</div>}
            </div>
          ))}
        </div>
      </div>}

      {/* HEADER */}
      <div style={{background:T.header,borderBottom:'1px solid '+T.border,padding:'11px 14px',display:'flex',alignItems:'center',justifyContent:'space-between',position:'sticky',top:0,zIndex:100}}>
        <div style={{display:'flex',alignItems:'center',gap:8}}>
          <span style={{fontSize:20}}>⚡</span>
          <div><div style={{fontWeight:700,fontSize:14,color:'#f1f5f9'}}>NTS ELECTRIC</div><div style={{fontSize:10,color:role==='admin'?'#93c5fd':'#c4b5fd'}}>{role==='admin'?'🛡 แอดมิน':'👷 '+myName}</div></div>
        </div>
        <div style={{display:'flex',alignItems:'center',gap:1}}>
          {NAV.map(n=>(
            <button key={n.id} onClick={()=>setView(n.id)} title={n.tip} style={{width:32,height:32,borderRadius:7,border:'none',cursor:'pointer',fontSize:13,background:view===n.id?T.navActive:'transparent',color:view===n.id?T.navTxt:'#64748b',position:'relative'}}>
              {n.icon}
              {n.id==='jobs'&&pendingN>0&&<span style={{position:'absolute',top:3,right:3,width:6,height:6,background:'#ef4444',borderRadius:'50%'}}/>}
              {n.id==='jobs'&&staleJobs.length>0&&<span style={{position:'absolute',top:0,left:0,width:7,height:7,background:'#f97316',borderRadius:'50%'}}/>}
            </button>
          ))}
          <button onClick={()=>setDarkMode(!darkMode)} style={{width:32,height:32,borderRadius:7,border:'none',cursor:'pointer',fontSize:13,background:'transparent',color:'#64748b'}}>{darkMode?'☀️':'🌙'}</button>
          <button onClick={()=>{setRole('');setMyName('');setView('jobs')}} style={{width:32,height:32,borderRadius:7,border:'none',cursor:'pointer',fontSize:13,background:'transparent',color:'#ef4444',marginLeft:4}}>↩</button>
        </div>
      </div>

      <div style={{maxWidth:680,margin:'0 auto',padding:'14px 12px 80px'}}>

        {/* STALE ALERT */}
        {staleJobs.length>0&&role==='admin'&&<div style={{background:'#ef444422',border:'1px solid #ef444444',borderRadius:12,padding:'10px 14px',marginBottom:12,display:'flex',justifyContent:'space-between',alignItems:'center'}}>
          <div style={{fontSize:13,color:'#fca5a5'}}>⚠️ {staleJobs.length} งานค้าง &gt;{staleHours}ชม. — {staleJobs.map(j=>jobCode(j.id)).join(', ')}</div>
        </div>}

        {/* NEW JOB */}
        {view==='new'&&<>
          <div style={{fontWeight:700,fontSize:16,marginBottom:12,color:T.text}}>➕ เปิด Job ใหม่</div>
          <Sec title="ประเภทงาน">
            <div style={{display:'flex',gap:8}}>
              {[{v:'inshop',l:'🏪 งานในร้าน',c:'#f59e0b'},{v:'onsite',l:'🚗 งานนอกร้าน',c:'#0ea5e9'}].map(o=>(
                <button key={o.v} onClick={()=>setForm({...form,job_type:o.v as 'inshop'|'onsite'})} style={{flex:1,padding:'10px',borderRadius:10,border:'2px solid '+(form.job_type===o.v?o.c:T.border),background:form.job_type===o.v?o.c+'22':T.input,color:form.job_type===o.v?o.c:T.muted,cursor:'pointer',fontFamily:"'Sarabun',sans-serif",fontSize:13,fontWeight:form.job_type===o.v?700:400}}>{o.l}</button>
              ))}
            </div>
          </Sec>
          <Sec title="ข้อมูลลูกค้า">
            <Fld label="ชื่อลูกค้า *" value={form.customer_name} onChange={v=>setForm({...form,customer_name:v})} placeholder="ชื่อ-นามสกุล"/>
            <Fld label="เบอร์โทร *" value={form.phone} onChange={v=>setForm({...form,phone:v})} placeholder="0XX-XXX-XXXX" type="tel"/>
            <Fld label="ที่อยู่" value={form.address||''} onChange={v=>setForm({...form,address:v})} placeholder="ที่อยู่"/>
          </Sec>
          <Sec title="ข้อมูลเครื่อง">
            <Fld label="ประเภทเครื่อง *" value={form.appliance} onChange={v=>setForm({...form,appliance:v})} placeholder="แอร์, ทีวี, ตู้เย็น..."/>
            <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:8}}>
              <Fld label="ยี่ห้อ" value={form.brand||''} onChange={v=>setForm({...form,brand:v})} placeholder="ยี่ห้อ"/>
              <Fld label="รุ่น" value={form.model||''} onChange={v=>setForm({...form,model:v})} placeholder="รุ่น"/>
            </div>
            <Fld label="Serial Number" value={form.serial_number||''} onChange={v=>setForm({...form,serial_number:v})} placeholder="S/N"/>
            <input ref={scanFileRef} type="file" accept="image/*" style={{display:'none'}} onChange={e=>{if(e.target.files?.[0]) scanLabel(e.target.files[0])}}/>
            <button onClick={()=>scanFileRef.current?.click()} disabled={scanLoading} style={{width:'100%',padding:'9px',background:'#8b5cf622',border:'1px solid #8b5cf644',borderRadius:8,color:'#8b5cf6',cursor:'pointer',fontFamily:"'Sarabun',sans-serif",fontSize:13,fontWeight:600}}>
              {scanLoading?'⏳ กำลังสแกน...':'📷 สแกนป้ายเครื่องอัตโนมัติ (AI)'}
            </button>
            <div style={{fontSize:12,color:T.muted,marginBottom:4}}>ประกัน</div>
            <div style={{display:'flex',gap:8}}>
              {[{v:'in',l:'🛡 ในประกัน',c:'#10b981'},{v:'out',l:'💳 นอกประกัน',c:'#f59e0b'}].map(o=>(
                <button key={o.v} onClick={()=>setForm({...form,warranty:o.v as 'in'|'out'})} style={{flex:1,padding:'9px',borderRadius:10,border:'2px solid '+(form.warranty===o.v?o.c:T.border),background:form.warranty===o.v?o.c+'22':T.input,color:form.warranty===o.v?o.c:T.muted,cursor:'pointer',fontFamily:"'Sarabun',sans-serif",fontSize:12,fontWeight:form.warranty===o.v?700:400}}>{o.l}</button>
              ))}
            </div>
          </Sec>
          <Sec title="อาการที่แจ้ง">
            <div style={{display:'flex',flexWrap:'wrap',gap:6,marginBottom:8}}>
              {SYMPTOM_TEMPLATES.map(t=><button key={t} onClick={()=>setForm({...form,symptom:form.symptom?(form.symptom+', '+t):t})} style={{padding:'5px 10px',borderRadius:20,border:'1px solid '+T.border,background:T.input,color:T.sub,cursor:'pointer',fontFamily:"'Sarabun',sans-serif",fontSize:12}}>{t}</button>)}
            </div>
            <textarea value={form.symptom||''} onChange={e=>setForm({...form,symptom:e.target.value})} placeholder="หรือพิมพ์เอง..." style={{...IS,resize:'vertical',minHeight:68}}/>
          </Sec>
          {form.job_type==='onsite'&&<Sec title="📅 นัดหมาย">
            <Fld label="วันที่นัด" value={form.appointment_date||''} onChange={v=>setForm({...form,appointment_date:v})} type="datetime-local"/>
            <Fld label="หมายเหตุ" value={form.appointment_note||''} onChange={v=>setForm({...form,appointment_note:v})} placeholder="รายละเอียด"/>
          </Sec>}
          <Sec title="💰 มัดจำ / การชำระเงิน">
            <div style={{display:'flex',gap:8}}>
              {[{v:'cash',l:'💵 เงินสด'},{v:'transfer',l:'📱 เงินโอน'}].map(o=>(
                <button key={o.v} onClick={()=>setForm({...form,payment_method:o.v as 'cash'|'transfer'})} style={{flex:1,padding:'9px',borderRadius:10,border:'2px solid '+(form.payment_method===o.v?'#10b981':T.border),background:form.payment_method===o.v?'#10b98122':T.input,color:form.payment_method===o.v?'#10b981':T.muted,cursor:'pointer',fontFamily:"'Sarabun',sans-serif",fontSize:13,fontWeight:form.payment_method===o.v?700:400}}>{o.l}</button>
              ))}
            </div>
            <Fld label="มัดจำ (บาท)" value={form.deposit||''} onChange={v=>setForm({...form,deposit:v})} placeholder="0 (ถ้ามี)" type="number"/>
          </Sec>
          <Sec title="รูปภาพ (ถ้ามี)">
            <input ref={fileRef} type="file" accept="image/*" style={{display:'none'}} onChange={addPhoto}/>
            <button onClick={()=>fileRef.current?.click()} style={{padding:'9px 14px',background:'#1e3a5f',border:'1px solid #3b82f644',borderRadius:8,color:'#93c5fd',cursor:'pointer',fontFamily:"'Sarabun',sans-serif",fontSize:13}}>📸 เพิ่มรูป</button>
            {form.photos.length>0&&<div style={{display:'flex',gap:8,flexWrap:'wrap'}}>{form.photos.map((p,i)=>(
              <div key={i} style={{position:'relative'}}><img src={p} style={{width:70,height:70,objectFit:'cover',borderRadius:8,border:'1px solid '+T.border}} alt=""/>
              <button onClick={()=>setForm({...form,photos:form.photos.filter((_,idx)=>idx!==i)})} style={{position:'absolute',top:-6,right:-6,width:18,height:18,borderRadius:'50%',background:'#ef4444',border:'none',color:'#fff',fontSize:10,cursor:'pointer'}}>✕</button></div>
            ))}</div>}
          </Sec>
          <button onClick={createJob} disabled={loading} style={{width:'100%',padding:'13px',background:'linear-gradient(135deg,#2563eb,#1d4ed8)',border:'none',borderRadius:12,color:'#fff',fontFamily:"'Sarabun',sans-serif",fontSize:15,fontWeight:700,cursor:'pointer',marginBottom:8,opacity:loading?0.7:1}}>{loading?'⏳ กำลังบันทึก...':'✅ เปิด Job'}</button>
          <button onClick={()=>{setForm({...EF});setView('jobs')}} style={{width:'100%',padding:'10px',background:'transparent',border:'1px solid '+T.border,borderRadius:12,color:T.muted,fontFamily:"'Sarabun',sans-serif",fontSize:13,cursor:'pointer'}}>ยกเลิก</button>
        </>}

        {/* JOBS LIST */}
        {view==='jobs'&&<>
          <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:10}}>
            <div style={{fontWeight:700,fontSize:16,color:T.text}}>📋 งานทั้งหมด</div>
            {role==='admin'&&<button onClick={()=>setView('new')} style={{padding:'7px 14px',background:'#2563eb',border:'none',borderRadius:8,color:'#fff',cursor:'pointer',fontFamily:"'Sarabun',sans-serif",fontSize:13,fontWeight:600}}>+ เปิด Job</button>}
          </div>
          <input value={search} onChange={e=>setSearch(e.target.value)} placeholder="🔍 ค้นหาชื่อ เบอร์ NTS..." style={{...IS,marginBottom:10}}/>
          <div style={{display:'flex',gap:6,marginBottom:8}}>
            {[{v:'all',l:'ทั้งหมด'},{v:'inshop',l:'🏪 ในร้าน'},{v:'onsite',l:'🚗 นอกร้าน'}].map(t=>(
              <button key={t.v} onClick={()=>setFType(t.v)} style={{padding:'5px 12px',borderRadius:20,border:'none',cursor:'pointer',fontSize:12,fontFamily:"'Sarabun',sans-serif",background:fType===t.v?'#0ea5e9':T.card,color:fType===t.v?'#fff':T.sub,fontWeight:fType===t.v?600:400}}>{t.l}</button>
            ))}
          </div>
          <div style={{display:'flex',gap:5,marginBottom:12,overflowX:'auto',paddingBottom:2}}>
            {(['all',...Object.keys(STATUS_LABELS)] as string[]).map(s=>(
              <button key={s} onClick={()=>setFStatus(s)} style={{padding:'4px 10px',borderRadius:20,border:'none',cursor:'pointer',fontSize:11,whiteSpace:'nowrap',fontFamily:"'Sarabun',sans-serif",background:fStatus===s?'#3b82f6':T.card,color:fStatus===s?'#fff':T.sub,fontWeight:fStatus===s?600:400}}>
                {s==='all'?`ทั้งหมด(${filtJobs.length})`:STATUS_LABELS[s]+`(${jobs.filter(j=>j.status===s).length})`}
              </button>
            ))}
          </div>
          {filtJobs.length===0&&<div style={{textAlign:'center',padding:'50px 20px',color:T.muted}}><div style={{fontSize:44,marginBottom:10}}>📂</div><div>ไม่พบงาน</div></div>}
          {filtJobs.map(job=><JobCard key={job.id} job={job} onClick={()=>openDetail(job)}/>)}
        </>}

        {/* TECH MY JOBS */}
        {view==='myjobs'&&<>
          <div style={{fontWeight:700,fontSize:16,marginBottom:12,color:T.text}}>📋 งานของ {myName}</div>
          {jobs.filter(j=>j.status==='queue').length>0&&<div style={{background:'#f9731622',border:'2px solid #f9731644',borderRadius:12,padding:'12px 14px',marginBottom:12}}>
            <div style={{fontSize:13,fontWeight:700,color:'#f97316',marginBottom:8}}>🏪 คิวในร้าน — {jobs.filter(j=>j.status==='queue').length} งาน (ใครว่างรับได้เลย!)</div>
            {jobs.filter(j=>j.status==='queue').map(job=>(
              <div key={job.id} style={{background:T.bg,borderRadius:10,padding:12,marginBottom:8,border:'1px solid #f9731633'}}>
                <div style={{fontWeight:700,fontSize:14,color:T.text,marginBottom:4}}><span style={{color:'#3b82f6',marginRight:6}}>{jobCode(job.id)}</span>{job.customer_name}</div>
                <div style={{fontSize:12,color:T.sub,marginBottom:4}}>⚡ {job.appliance} {job.brand}</div>
                {job.symptom&&<div style={{fontSize:12,color:T.muted,marginBottom:6}}>💬 {job.symptom}</div>}
                <button onClick={()=>selfAssign(job.id)} style={AB('#f97316')}>🙋 รับงานนี้</button>
              </div>
            ))}
          </div>}
          {jobs.filter(j=>j.status==='pending'&&j.assigned_to===myName).map(job=>(
            <div key={job.id} style={{background:T.card,borderRadius:14,padding:13,marginBottom:10,border:'1px solid #f59e0b44'}}>
              <div style={{fontWeight:700,fontSize:14,color:T.text,marginBottom:4}}><span style={{color:'#3b82f6',marginRight:6}}>{jobCode(job.id)}</span>{job.customer_name}</div>
              <div style={{fontSize:12,color:T.muted,marginBottom:6}}>{job.phone}{job.address?' · '+job.address:''}</div>
              <div style={{fontSize:13,color:T.sub,marginBottom:6}}>⚡ {job.appliance} {job.brand}</div>
              {job.symptom&&<div style={{fontSize:12,color:T.muted,marginBottom:8}}>💬 {job.symptom}</div>}
              <button onClick={()=>acceptJob(job.id)} style={AB('#8b5cf6')}>✋ รับงานนี้</button>
            </div>
          ))}
          <div style={{fontSize:12,color:T.muted,fontWeight:600,marginBottom:8,marginTop:4}}>งานที่กำลังดำเนินการ</div>
          {jobs.filter(j=>j.assigned_to===myName&&!['pending','done','returned','queue'].includes(j.status)).length===0&&<div style={{textAlign:'center',padding:'16px',color:T.muted,fontSize:13}}>ว่างอยู่ ✅</div>}
          {jobs.filter(j=>j.assigned_to===myName&&!['pending','done','returned','queue'].includes(j.status)).map(job=>(
            <div key={job.id} style={{background:T.card,borderRadius:14,padding:13,marginBottom:10,border:'1px solid '+T.border}}>
              <div style={{display:'flex',justifyContent:'space-between',marginBottom:6}}>
                <div><div style={{fontWeight:700,fontSize:14,color:T.text}}><span style={{color:'#3b82f6',marginRight:6}}>{jobCode(job.id)}</span>{job.customer_name}</div><div style={{fontSize:12,color:T.muted}}>{job.phone}</div></div>
                <span style={{background:STATUS_COLORS[job.status]+'22',color:STATUS_COLORS[job.status],padding:'3px 8px',borderRadius:20,fontSize:11,fontWeight:600}}>{STATUS_LABELS[job.status]}</span>
              </div>
              <div style={{fontSize:13,color:T.sub,marginBottom:8}}>⚡ {job.appliance} {job.brand}</div>
              <button onClick={()=>openDetail(job)} style={AB('#06b6d4')}>📝 บันทึกผลการซ่อม</button>
            </div>
          ))}
        </>}

        {/* INSHOP */}
        {view==='inshop'&&<>
          <div style={{fontWeight:700,fontSize:16,marginBottom:4,color:T.text}}>🏪 งานในร้าน</div>
          {jobs.filter(j=>j.status==='queue').length>0&&<div style={{background:'#f9731622',border:'1px solid #f9731644',borderRadius:10,padding:'10px 14px',marginBottom:12,fontSize:13,color:'#f97316'}}>🟠 คิวรอช่างรับ: <b>{jobs.filter(j=>j.status==='queue').length} งาน</b></div>}
          {jobs.filter(j=>j.job_type==='inshop'&&!['done','returned'].includes(j.status)).map(job=><JobCard key={job.id} job={job} onClick={()=>openDetail(job)}/>)}
        </>}

        {/* TECHNICIAN ASSIGN */}
        {view==='technician'&&<>
          <div style={{fontWeight:700,fontSize:16,marginBottom:4,color:T.text}}>🚗 ส่งงานนอกร้าน</div>
          {jobs.filter(j=>j.job_type==='onsite'&&(j.status==='pending'||j.status==='assigned')).length===0&&<div style={{textAlign:'center',padding:'40px 20px',color:T.muted}}><div style={{fontSize:36,marginBottom:8}}>✅</div><div>ส่งงานครบแล้ว</div></div>}
          {jobs.filter(j=>j.job_type==='onsite'&&(j.status==='pending'||j.status==='assigned')).map(job=>(
            <div key={job.id} style={{background:T.card,borderRadius:14,padding:13,marginBottom:10,border:'1px solid '+(job.status==='pending'?'#f59e0b44':'#3b82f644')}}>
              <div style={{display:'flex',justifyContent:'space-between',marginBottom:8}}>
                <div><div style={{fontWeight:700,fontSize:14,color:T.text}}><span style={{color:'#3b82f6',marginRight:6}}>{jobCode(job.id)}</span>{job.customer_name}</div><div style={{fontSize:12,color:T.muted}}>{job.appliance} · {fmtDate(job.created_at)}</div></div>
                <span style={{background:STATUS_COLORS[job.status]+'22',color:STATUS_COLORS[job.status],padding:'3px 8px',borderRadius:20,fontSize:11,fontWeight:600}}>{STATUS_LABELS[job.status]}</span>
              </div>
              {job.assigned_to&&<div style={{fontSize:12,color:'#3b82f6',marginBottom:8}}>📨 ส่งให้: {job.assigned_to}</div>}
              <div style={{display:'flex',flexWrap:'wrap',gap:6}}>{techs.filter(t=>t.role==='tech').map(t=>(
                <button key={t.id} onClick={()=>assignJob(job.id,t.name)} style={{padding:'7px 12px',background:job.assigned_to===t.name?'#1e3a5f':T.input,border:'1px solid '+(job.assigned_to===t.name?'#3b82f6':T.border),borderRadius:8,color:job.assigned_to===t.name?'#93c5fd':T.muted,cursor:'pointer',fontFamily:"'Sarabun',sans-serif",fontSize:12,fontWeight:job.assigned_to===t.name?700:400}}>👷 {t.name}</button>
              ))}</div>
            </div>
          ))}
        </>}

        {/* DETAIL */}
        {view==='detail'&&selJob&&(()=>{
          const job = jobs.find(j=>j.id===selJob.id)||selJob
          const tc = totalCost(job)
          const dep = job.deposit || 0
          const unpaid = Math.max(0, tc - dep)
          return (
            <>
              <div style={{display:'flex',alignItems:'center',gap:6,marginBottom:12,flexWrap:'wrap'}}>
                <button onClick={()=>setView(role==='tech'?'myjobs':'jobs')} style={BB()}>← กลับ</button>
                <div style={{fontWeight:700,fontSize:15,color:'#3b82f6'}}>{jobCode(job.id)}</div>
                <span style={{fontSize:11,color:T.muted}}>{fmtDate(job.created_at)}</span>
                <span style={{fontSize:11,padding:'2px 8px',borderRadius:10,background:job.job_type==='onsite'?'#0ea5e922':'#f59e0b22',color:job.job_type==='onsite'?'#38bdf8':'#f59e0b'}}>{job.job_type==='onsite'?'🚗 นอกร้าน':'🏪 ในร้าน'}</span>
                <span style={{background:STATUS_COLORS[job.status]+'22',color:STATUS_COLORS[job.status],padding:'3px 8px',borderRadius:20,fontSize:11,fontWeight:600,marginLeft:'auto'}}>{STATUS_LABELS[job.status]}</span>
              </div>
              <div style={{display:'flex',gap:8,marginBottom:12,flexWrap:'wrap'}}>
                <button onClick={()=>printBill(job)} style={{flex:1,padding:'9px',background:'#1e3a5f',border:'1px solid #3b82f644',borderRadius:10,color:'#93c5fd',cursor:'pointer',fontFamily:"'Sarabun',sans-serif",fontSize:13,fontWeight:600}}>🖨 พิมพ์ใบงาน</button>
                <button onClick={()=>setShowQR(job)} style={{padding:'9px 12px',background:'#8b5cf622',border:'1px solid #8b5cf644',borderRadius:10,color:'#8b5cf6',cursor:'pointer',fontFamily:"'Sarabun',sans-serif",fontSize:13}}>📱 QR</button>
                {['checking','accepted','waitingParts'].includes(job.status)&&<button onClick={()=>quickClose(job.id)} style={{flex:1,padding:'9px',background:'#10b98122',border:'1px solid #10b98144',borderRadius:10,color:'#10b981',cursor:'pointer',fontFamily:"'Sarabun',sans-serif",fontSize:13,fontWeight:600}}>⚡ ปิดด่วน</button>}
              </div>

              <Sec title="ข้อมูลลูกค้า">
                <IR label="ชื่อ" value={job.customer_name}/>
                <div style={{display:'flex',justifyContent:'space-between',alignItems:'center'}}>
                  <IR label="เบอร์" value={job.phone}/>
                  <button onClick={()=>setCustHistoryPhone(job.phone)} style={{padding:'4px 10px',background:'#3b82f622',border:'1px solid #3b82f644',borderRadius:8,color:'#3b82f6',cursor:'pointer',fontFamily:"'Sarabun',sans-serif",fontSize:11,marginLeft:8}}>📱 ดูประวัติ</button>
                </div>
                <IR label="ที่อยู่" value={job.address||'—'}/>
              </Sec>
              <Sec title="ข้อมูลเครื่อง">
                <IR label="ประเภท" value={job.appliance}/><IR label="ยี่ห้อ" value={job.brand||'—'}/><IR label="รุ่น" value={job.model||'—'}/><IR label="S/N" value={job.serial_number||'—'}/>
                {job.warranty&&<div style={{display:'flex',gap:8,fontSize:13}}><span style={{color:T.muted,minWidth:84}}>ประกัน</span><span style={{color:job.warranty==='in'?'#10b981':'#f59e0b',fontWeight:700}}>{job.warranty==='in'?'🛡 ในประกัน':'💳 นอกประกัน'}</span></div>}
              </Sec>

              {dep>0&&<div style={{background:'#f59e0b22',border:'1px solid #f59e0b44',borderRadius:10,padding:'10px 14px',marginBottom:12,fontSize:13}}>
                <div style={{color:'#f59e0b',fontWeight:600}}>💳 มัดจำแล้ว: {dep.toLocaleString()} บาท · {job.payment_method==='transfer'?'📱 เงินโอน':'💵 เงินสด'}</div>
                {unpaid>0&&job.status==='done'&&<div style={{color:'#ef4444',fontWeight:700,marginTop:4}}>🔴 ค้างจ่าย: {unpaid.toLocaleString()} บาท</div>}
              </div>}

              {job.symptom&&<Sec title="อาการที่ลูกค้าแจ้ง"><div style={{fontSize:13,color:T.text,lineHeight:1.7}}>{job.symptom}</div></Sec>}
              {job.photos&&job.photos.length>0&&<Sec title="รูปภาพ"><div style={{display:'flex',gap:8,flexWrap:'wrap'}}>{job.photos.map((p,i)=><img key={i} src={p} style={{width:80,height:80,objectFit:'cover',borderRadius:8,border:'1px solid '+T.border}} alt=""/>)}</div></Sec>}
              {job.appointment_date&&<div style={{background:'#1e3a5f22',border:'1px solid #3b82f644',borderRadius:10,padding:'10px 14px',marginBottom:12,fontSize:13,color:'#93c5fd'}}>📅 {fmtDT(job.appointment_date)}{job.appointment_note&&' — '+job.appointment_note}</div>}

              <Sec title="📝 หมายเหตุ / โน้ต">
                {job.notes?<div style={{fontSize:12,color:T.sub,whiteSpace:'pre-wrap',lineHeight:1.8,background:T.bg,borderRadius:8,padding:'8px 10px'}}>{job.notes.trim()}</div>:<div style={{fontSize:12,color:T.muted}}>ยังไม่มีหมายเหตุ</div>}
                <div style={{display:'flex',gap:8}}>
                  <input value={noteInput} onChange={e=>setNoteInput(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'){addNote(job.id,noteInput)}}} placeholder="เพิ่มหมายเหตุ... (Enter บันทึก)" style={{...IS,flex:1}}/>
                  <button onClick={()=>addNote(job.id,noteInput)} style={{padding:'9px 14px',background:'#2563eb',border:'none',borderRadius:8,color:'#fff',fontFamily:"'Sarabun',sans-serif",fontSize:13,cursor:'pointer',flexShrink:0}}>+ บันทึก</button>
                </div>
              </Sec>

              {role==='admin'&&job.status==='pending'&&<Sec title="ส่งงานให้ช่าง"><div style={{display:'flex',flexWrap:'wrap',gap:8}}>{techs.filter(t=>t.role==='tech').map(t=><button key={t.id} onClick={()=>assignJob(job.id,t.name)} style={{padding:'8px 14px',background:'#1e3a5f',border:'1px solid #3b82f6',borderRadius:8,color:'#93c5fd',cursor:'pointer',fontFamily:"'Sarabun',sans-serif",fontSize:13}}>👷 {t.name}</button>)}</div></Sec>}
              {job.status==='assigned'&&<div style={{background:'#1e3a5f22',border:'1px solid #3b82f644',borderRadius:10,padding:12,marginBottom:12,color:'#93c5fd',fontSiz