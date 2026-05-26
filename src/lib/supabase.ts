import { createClient } from '@supabase/supabase-js'

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!

export const supabase = createClient(supabaseUrl, supabaseAnonKey)

// Types
export type JobStatus = 'queue' | 'pending' | 'assigned' | 'accepted' | 'checking' | 'waitingParts' | 'returned' | 'done'

export interface Job {
  id: number
  customer_name: string
  phone: string
  address?: string
  appliance: string
  brand?: string
  model?: string
  serial_number?: string
  warranty?: 'in' | 'out'
  job_type: 'inshop' | 'onsite'
  symptom?: string
  notes?: string
  status: JobStatus
  assigned_to?: string
  closed_by?: string
  issue?: string
  parts_text?: string
  labor_cost: number
  parts_cost: number
  cost_price: number
  deposit: number
  payment_method: 'cash' | 'transfer'
  return_reason?: string
  customer_signature?: string
  received_at?: string
  appointment_date?: string
  appointment_note?: string
  photos?: string[]
  done_at?: string
  created_at: string
  updated_at: string
  job_history?: JobHistory[]
}

export interface JobHistory {
  id: string
  job_id: number
  action: string
  actor?: string
  created_at: string
}

export interface Technician {
  id: string
  name: string
  pin: string
  role: 'admin' | 'tech'
  active: boolean
  created_at: string
}

export interface Part {
  id: string
  name: string
  stock: number
  unit: string
  price: number
  cost: number
  active: boolean
}

// Helper functions
export function jobCode(id: number) {
  return 'NTS' + String(id).padStart(4, '0')
}

export function totalCost(job: Pick<Job, 'labor_cost' | 'parts_cost'>) {
  return (job.labor_cost || 0) + (job.parts_cost || 0)
}

export function profitAmount(job: Pick<Job, 'labor_cost' | 'parts_cost' | 'cost_price'>) {
  return totalCost(job) - (job.cost_price || 0)
}

export function remaining(job: Pick<Job, 'labor_cost' | 'parts_cost' | 'deposit'>) {
  return Math.max(0, totalCost(job) - (job.deposit || 0))
}
