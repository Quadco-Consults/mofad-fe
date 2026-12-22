'use client'

import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useRouter } from 'next/navigation'
import { AppLayout } from '@/components/layout/AppLayout'
import { CUSTOMER_CATEGORIES } from './[id]/TaxDetailsEditor'
import api from '@/lib/apiClient'
import { useCan } from '@/hooks/usePermissions'
import { Button } from '@/components/ui/Button'
import { PageHeader } from '@/components/ui/PageHeader'
import { DataTable } from '@/components/ui/DataTable'
import { StatusBadge } from '@/components/ui/StatusBadge'
import { Money } from '@/components/ui/Money'
import { Pagination } from '@/components/ui/Pagination'
import {
  Plus,
  CheckCircle,
  X,
  Loader2,
} from 'lucide-react'

interface Customer {
  id: number
  name: string
  email: string | null
  phone_number: string | null
  address: string | null
  customer_type: {
    id: number
    name: string
  } | null
  customer_type_name?: string
  tax_number: string | null
  contact_person: string | null
  credit_limit: number | null
  payment_terms: number | null
  notes: string | null
  status: 'active' | 'inactive' | 'suspended'
  is_verified: boolean
  current_balance: number
  total_orders: number
  total_spent: number
  created_at: string
  updated_at: string
}

interface CustomerType {
  id: number
  name: string
  description: string | null
  is_active: boolean
}

export default function CustomersPage() {
  const router = useRouter()
  const queryClient = useQueryClient()
  const can = useCan()
  const [searchTerm, setSearchTerm] = useState('')
  const [currentPage, setCurrentPage] = useState(1)
  const [showAddModal, setShowAddModal] = useState(false)
  const [showSuccessModal, setShowSuccessModal] = useState(false)
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null)

  // Form state
  const [formData, setFormData] = useState({
    name: '',
    customer_type: '',
    email: '',
    phone_number: '',
    address: '',
    contact_person: '',
    credit_limit: '',
    payment_terms: '',
    notes: '',
    tax_id: '',
    customer_category: 'retail',
    is_own_branch: false,
  })

  const itemsPerPage = 30

  // Fetch customers with search and pagination
  const { data: customersResponse, isLoading: customersLoading, error: customersError } = useQuery({
    queryKey: ['customers', { search: searchTerm, page: currentPage, page_size: itemsPerPage }],
    queryFn: () => api.getCustomers({
      search: searchTerm || undefined,
      page: currentPage,
      page_size: itemsPerPage
    })
  })

  // Fetch customer types for the form
  const { data: customerTypes } = useQuery({
    queryKey: ['customer-types'],
    queryFn: () => api.getCustomerTypes({ is_active: true })
  })

  // Create customer mutation
  const createCustomerMutation = useMutation({
    mutationFn: (data: any) => api.createCustomer(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['customers'] })
      setShowAddModal(false)
      setShowSuccessModal(true)
      // Reset form
      setFormData({
        name: '',
        customer_type: '',
        email: '',
        phone_number: '',
        address: '',
        contact_person: '',
        credit_limit: '',
        payment_terms: '',
        notes: '',
        tax_id: '',
        customer_category: 'retail',
        is_own_branch: false,
      })
    },
    onError: (error) => {
      console.error('Error creating customer:', error)
      // TODO: Show error message to user
    }
  })

  const customers = customersResponse?.results || customersResponse?.data?.results || []
  const totalCount = customersResponse?.paginator?.count || customersResponse?.data?.paginator?.count || customersResponse?.count || 0
  const totalPages = customersResponse?.paginator?.total_pages || customersResponse?.data?.paginator?.total_pages || Math.ceil(totalCount / itemsPerPage)

  const paginatedCustomers = customers

  const handleAddCustomer = () => {
    setShowAddModal(true)
  }

  const handleSubmitCustomer = () => {
    const submitData = {
      name: formData.name,
      email: formData.email || undefined,
      phone_number: formData.phone_number || undefined,
      address: formData.address || undefined,
      customer_type: parseInt(formData.customer_type),
      contact_person: formData.contact_person || undefined,
      credit_limit: formData.credit_limit ? parseFloat(formData.credit_limit) : undefined,
      payment_terms: formData.payment_terms ? parseInt(formData.payment_terms) : undefined,
      tax_id: formData.tax_id.trim() || undefined,
      customer_category: formData.customer_category,
      is_own_branch: formData.is_own_branch,
      notes: formData.notes || undefined,
    }

    createCustomerMutation.mutate(submitData)
  }

  return (
    <AppLayout>
      <div className="space-y-6">
        <PageHeader
          title="Customers"
          subtitle="Direct-sale customers: what they owe, their credit and their orders."
          actions={can('customers.add_customer') ? (
            <Button onClick={handleAddCustomer}><Plus className="mr-2 h-4 w-4" /> Add customer</Button>
          ) : undefined}
        />

        <DataTable<any>
          caption="Customers"
          columns={[
            {
              key: 'name', header: 'Customer', sortable: true,
              render: (c) => (
                <div>
                  <div className="font-medium text-gray-900">{c.name}</div>
                  <div className="text-xs text-gray-600">{[c.customer_code, c.contact_person].filter(Boolean).join(' · ')}</div>
                </div>
              ),
            },
            { key: 'type', header: 'Type', sortable: true, value: (c) => c.customer_type?.name || c.customer_type_name || '' },
            {
              key: 'contact', header: 'Contact', value: (c) => [c.phone_number, c.email].filter(Boolean).join(' '),
              render: (c) => (
                <div className="text-sm text-gray-700">
                  {c.phone_number && <div>{c.phone_number}</div>}
                  {c.email && <div className="text-gray-600">{c.email}</div>}
                </div>
              ),
            },
            {
              key: 'owes', header: 'Owes us', align: 'right', sortable: true,
              value: (c) => Math.max(0, -Number(c.current_balance || 0)),
              render: (c) => {
                const bal = Number(c.current_balance || 0)
                return bal < 0 ? <Money value={-bal} className="font-semibold" />
                  : bal > 0 ? <span className="text-sm text-gray-600">In credit <Money value={bal} /></span>
                  : <span className="text-gray-400">—</span>
              },
            },
            { key: 'credit_limit', header: 'Credit limit', align: 'right', sortable: true, value: (c) => Number(c.credit_limit || 0), render: (c) => (Number(c.credit_limit) ? <Money value={c.credit_limit} whole /> : <span className="text-gray-400">—</span>) },
            { key: 'total_orders', header: 'Orders', align: 'right', sortable: true, value: (c) => Number(c.total_orders || 0) },
            { key: 'status', header: 'Status', value: (c) => c.status, render: (c) => <StatusBadge status={c.status === 'suspended' ? 'rejected' : c.status} label={c.status ? c.status.charAt(0).toUpperCase() + c.status.slice(1) : ''} /> },
          ]}
          rows={paginatedCustomers}
          rowKey={(c) => c.id}
          loading={customersLoading}
          error={customersError ? 'Could not load customers. Please try again.' : null}
          server={{ search: searchTerm, onSearch: (v) => { setSearchTerm(v); setCurrentPage(1) }, filter: '', onFilter: () => {} }}
          searchPlaceholder="Search by name, code, phone or email"
          exportName="customers"
          onRowClick={(c) => router.push(`/customers/${c.id}`)}
          emptyTitle="No customers yet"
          emptyAction={can('customers.add_customer') ? <Button onClick={handleAddCustomer}><Plus className="mr-2 h-4 w-4" /> Add customer</Button> : undefined}
          footer={totalPages > 1 ? (
            <Pagination currentPage={currentPage} totalPages={totalPages} totalCount={totalCount} pageSize={itemsPerPage} onPageChange={setCurrentPage} />
          ) : undefined}
        />
      </div>

      {/* Add Customer Modal */}
      {showAddModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between p-8 border-b border-gray-200">
              <h2 className="text-2xl font-bold text-gray-900">add customer</h2>
              <button
                onClick={() => setShowAddModal(false)}
                className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
              >
                <X className="w-6 h-6" />
              </button>
            </div>

            <div className="p-8 space-y-6">
              {/* Customer ID */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Customer ID *</label>
                <input
                  type="text"
                  className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-orange-500 focus:border-orange-500"
                  placeholder="Auto-generated"
                  disabled
                />
              </div>

              {/* Customer Name and Type */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Customer Name *</label>
                  <input
                    type="text"
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-orange-500 focus:border-orange-500"
                    placeholder="Enter customer name"
                    required
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Customer Type *</label>
                  <select
                    value={formData.customer_type}
                    onChange={(e) => setFormData({ ...formData, customer_type: e.target.value })}
                    className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-orange-500 focus:border-orange-500"
                    required
                  >
                    <option value="">Select customer type</option>
                    {customerTypes?.results?.map((type: CustomerType) => (
                      <option key={type.id} value={type.id}>{type.name}</option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Email and Phone */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Email</label>
                  <input
                    type="email"
                    value={formData.email}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-orange-500 focus:border-orange-500"
                    placeholder="customer@email.com"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Phone Number</label>
                  <input
                    type="tel"
                    value={formData.phone_number}
                    onChange={(e) => setFormData({ ...formData, phone_number: e.target.value })}
                    className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-orange-500 focus:border-orange-500"
                    placeholder="+234 xxx xxx xxxx"
                  />
                </div>
              </div>

              {/* Contact Person and Address */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Contact Person</label>
                  <input
                    type="text"
                    value={formData.contact_person}
                    onChange={(e) => setFormData({ ...formData, contact_person: e.target.value })}
                    className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-orange-500 focus:border-orange-500"
                    placeholder="Enter contact person name"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Address</label>
                  <input
                    type="text"
                    value={formData.address}
                    onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                    className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-orange-500 focus:border-orange-500"
                    placeholder="Enter address"
                  />
                </div>
              </div>

              {/* Credit Limit and Payment Terms */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Credit Limit (₦)</label>
                  <input
                    type="number"
                    value={formData.credit_limit}
                    onChange={(e) => setFormData({ ...formData, credit_limit: e.target.value })}
                    className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-orange-500 focus:border-orange-500"
                    placeholder="0.00"
                    min="0"
                    step="0.01"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Payment Terms (Days)</label>
                  <input
                    type="number"
                    value={formData.payment_terms}
                    onChange={(e) => setFormData({ ...formData, payment_terms: e.target.value })}
                    className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-orange-500 focus:border-orange-500"
                    placeholder="30"
                    min="0"
                  />
                </div>
              </div>

              {/* Tax and NRS e-invoicing */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Category</label>
                  <select
                    value={formData.customer_category}
                    onChange={(e) => setFormData({ ...formData, customer_category: e.target.value })}
                    className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-orange-500 focus:border-orange-500"
                  >
                    {CUSTOMER_CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">TIN</label>
                  <input
                    type="text"
                    value={formData.tax_id}
                    onChange={(e) => setFormData({ ...formData, tax_id: e.target.value })}
                    className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-orange-500 focus:border-orange-500"
                    placeholder="Needed on NRS e-invoices for businesses"
                  />
                </div>
                <label className="flex items-start gap-2 text-sm md:col-span-2">
                  <input type="checkbox" className="mt-1" checked={formData.is_own_branch}
                    onChange={(e) => setFormData({ ...formData, is_own_branch: e.target.checked })} />
                  <span>Our own branch (e.g. GUDU SHOP)<span className="block text-xs text-gray-500">Supplies to it get no tax invoice and are not reported to the NRS.</span></span>
                </label>
              </div>

              {/* Notes */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Notes</label>
                <textarea
                  value={formData.notes}
                  onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                  className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-orange-500 focus:border-orange-500"
                  placeholder="Additional notes about the customer"
                  rows={3}
                />
              </div>
            </div>

            <div className="p-8 border-t border-gray-200 flex justify-end">
              <button
                onClick={handleSubmitCustomer}
                disabled={createCustomerMutation.isPending}
                className="px-8 py-3 bg-green-600 hover:bg-green-700 disabled:bg-green-400 disabled:cursor-not-allowed text-white rounded-lg font-medium transition-colors flex items-center gap-2"
              >
                {createCustomerMutation.isPending && (
                  <Loader2 className="w-4 h-4 animate-spin" />
                )}
                {createCustomerMutation.isPending ? 'Saving...' : 'Save'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Success Modal */}
      {showSuccessModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="relative bg-white rounded-2xl max-w-md w-full p-8 text-center">
            <button
              type="button"
              onClick={() => setShowSuccessModal(false)}
              className="absolute top-4 right-4 p-1 text-gray-400 hover:text-gray-600 rounded transition-colors z-10"
              aria-label="Close"
            >
              <X className="h-5 w-5" />
            </button>
            <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-6">
              <CheckCircle className="w-8 h-8 text-green-600" />
            </div>
            <h2 className="text-2xl font-bold text-gray-900 mb-4">Success</h2>
            <p className="text-gray-600 mb-6">
              Customer has been successfully added to the system.
            </p>
            <button
              onClick={() => setShowSuccessModal(false)}
              className="w-full px-6 py-3 bg-gradient-to-r from-orange-500 to-orange-600 text-white rounded-lg font-medium hover:from-orange-600 hover:to-orange-700 transition-all duration-200"
            >
              Continue
            </button>
          </div>
        </div>
      )}
    </AppLayout>
  )
}