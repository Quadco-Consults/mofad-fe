'use client'

import { useQuery } from '@tanstack/react-query'
import apiClient from '@/lib/apiClient'

/**
 * Where an employee works: head office, a lube bay or a car wash. Payroll charges each
 * salary there - site staff are paid from that site's revenue, head office staff from
 * what is left of all the businesses (owner, 2026-12-02).
 */
export interface WorkLocationValue {
  work_location: 'head_office' | 'lubebay' | 'carwash'
  lubebay: string
  carwash: string
}

export const WORK_LOCATION_OPTIONS = [
  { value: 'head_office', label: 'Head office' },
  { value: 'lubebay', label: 'Lube bay' },
  { value: 'carwash', label: 'Car wash' },
] as const

const list = (data: any): any[] => data?.results ?? data?.data?.results ?? (Array.isArray(data) ? data : data?.data ?? [])

export function workLocationPayload(value: WorkLocationValue) {
  return {
    work_location: value.work_location,
    lubebay: value.work_location === 'lubebay' && value.lubebay ? Number(value.lubebay) : null,
    carwash: value.work_location === 'carwash' && value.carwash ? Number(value.carwash) : null,
  }
}

/** Returns an error message for the form, or null when the location is complete. */
export function workLocationError(value: WorkLocationValue): string | null {
  if (value.work_location === 'lubebay' && !value.lubebay) return 'Choose the lube bay this employee works at.'
  if (value.work_location === 'carwash' && !value.carwash) return 'Choose the car wash this employee works at.'
  return null
}

export default function WorkLocationFields({
  value,
  onChange,
  error,
  inputClass,
}: {
  value: WorkLocationValue
  onChange: (next: WorkLocationValue) => void
  error?: string
  inputClass: string
}) {
  const { data: bayData } = useQuery({
    queryKey: ['lubebays', 'employee-location'],
    queryFn: () => apiClient.get('/lubebays/', { size: 200 }),
    enabled: value.work_location === 'lubebay',
  })
  const { data: washData } = useQuery({
    queryKey: ['carwashes', 'employee-location'],
    queryFn: () => apiClient.get('/carwashes/', { size: 200 }),
    enabled: value.work_location === 'carwash',
  })
  const sites = value.work_location === 'lubebay' ? list(bayData) : list(washData)
  const siteKey = value.work_location === 'lubebay' ? 'lubebay' : 'carwash'

  return (
    <>
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">
          Work Location <span className="text-red-500">*</span>
        </label>
        <select
          value={value.work_location}
          onChange={(e) => onChange({ ...value, work_location: e.target.value as WorkLocationValue['work_location'] })}
          className={inputClass}
        >
          {WORK_LOCATION_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        <p className="text-xs text-gray-500 mt-1">
          {value.work_location === 'head_office'
            ? 'Salary is paid from the total of all the businesses.'
            : `Salary is charged to this ${value.work_location === 'lubebay' ? 'lube bay' : 'car wash'} and paid from its revenue.`}
        </p>
      </div>
      {value.work_location !== 'head_office' && (
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            {value.work_location === 'lubebay' ? 'Lube Bay' : 'Car Wash'} <span className="text-red-500">*</span>
          </label>
          <select
            value={value[siteKey]}
            onChange={(e) => onChange({ ...value, [siteKey]: e.target.value })}
            className={`${inputClass} ${error ? 'border-red-500' : ''}`}
          >
            <option value="">Select {value.work_location === 'lubebay' ? 'lube bay' : 'car wash'}...</option>
            {sites.map((site: any) => (
              <option key={site.id} value={String(site.id)}>
                {site.name}
              </option>
            ))}
          </select>
          {error && <p className="text-xs text-red-600 mt-1">{error}</p>}
        </div>
      )}
    </>
  )
}
