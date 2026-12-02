'use client'

import { useState, useEffect, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import { Search, Plus, Edit, Trash2, Eye, Users, Shield, UserCheck, UserX, Loader2, RefreshCw, MapPin, Building, Store } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Checkbox } from '@/components/ui/Checkbox'
import { BulkActionBar } from '@/components/ui/BulkActionBar'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { useSelection } from '@/hooks/useSelection'
import { AppLayout } from '@/components/layout/AppLayout'
import api from '@/lib/apiClient'
import { useCan } from '@/hooks/usePermissions'
import { useConfirm } from '@/components/ui/ConfirmProvider'

interface User {
  id: number
  email: string
  first_name: string
  last_name: string
  full_name: string
  phone: string | null
  roles?: string[]  // Multi-role support (array of role names)
  role?: string     // Primary role for backward compatibility
  department: number | null
  department_details?: {
    id: number
    name: string
    description: string | null
  }
  employee_id: string | null
  is_active: boolean
  is_staff: boolean
  date_joined: string
  entity_access?: {
    has_all_warehouse_access: boolean
    has_all_substore_access: boolean
    has_all_lubebay_access: boolean
    warehouse_count: number | string
    substore_count: number | string
    lubebay_count: number | string
  }
}

interface Entity {
  id: number
  name: string
  code: string
}

interface EntityAccessForm {
  has_all_warehouse_access: boolean
  has_all_substore_access: boolean
  has_all_lubebay_access: boolean
  warehouse_ids: number[]
  substore_ids: number[]
  lubebay_ids: number[]
}

interface NewUserForm {
  email: string
  password: string
  confirm_password: string
  first_name: string
  last_name: string
  phone: string
  roles: string[]  // Multi-role support
  department: string
  employee_id: string
  send_welcome_email: boolean
}

const initialNewUserForm: NewUserForm = {
  email: '',
  password: '',
  confirm_password: '',
  first_name: '',
  last_name: '',
  phone: '',
  roles: [],  // Empty array for multi-role
  department: '',
  employee_id: '',
  send_welcome_email: true,
}

// Roles will be fetched from backend dynamically
const defaultSystemRoles = [
  { value: 'user', label: 'Regular User' },
]

function UsersPage() {
  const can = useCan()
  const confirmAction = useConfirm()
  const router = useRouter()
  const [users, setUsers] = useState<User[]>([])
  const [totalCount, setTotalCount] = useState(0)
  const [totalActiveCount, setTotalActiveCount] = useState(0)

  // Available departments fetched from backend
  const [availableDepartments, setAvailableDepartments] = useState<Array<{ value: number; label: string }>>([])

  const [totalInactiveCount, setTotalInactiveCount] = useState(0)
  const [isLoading, setIsLoading] = useState(true)
  const [searchTerm, setSearchTerm] = useState('')
  const [roleFilter, setRoleFilter] = useState<string>('all')
  const [statusFilter, setStatusFilter] = useState<string>('all')
  const [departmentFilter, setDepartmentFilter] = useState<string>('all')
  const [employeeTypeFilter, setEmployeeTypeFilter] = useState<string>('all')
  const [currentPage, setCurrentPage] = useState(1)
  const [pageSize] = useState(20)

  // Dynamic roles from backend
  const [availableRoles, setAvailableRoles] = useState<Array<{ value: string; label: string }>>(defaultSystemRoles)

  const [showAddModal, setShowAddModal] = useState(false)
  const [showEditModal, setShowEditModal] = useState(false)
  const [showBulkDeleteModal, setShowBulkDeleteModal] = useState(false)
  const [selectedUser, setSelectedUser] = useState<User | null>(null)

  // Selection hook for bulk operations
  const selection = useSelection<User>()
  const [isBulkDeleting, setIsBulkDeleting] = useState(false)
  const [editForm, setEditForm] = useState<Partial<User> | null>(null)
  const [newUserForm, setNewUserForm] = useState<NewUserForm>(initialNewUserForm)

  const [isSaving, setIsSaving] = useState(false)
  const [successMessage, setSuccessMessage] = useState('')
  const [errorMessage, setErrorMessage] = useState('')

  // Entity Access State
  const [showEntityAccessModal, setShowEntityAccessModal] = useState(false)
  const [entityAccessUser, setEntityAccessUser] = useState<User | null>(null)
  const [entityAccessForm, setEntityAccessForm] = useState<EntityAccessForm>({
    has_all_warehouse_access: false,
    has_all_substore_access: false,
    has_all_lubebay_access: false,
    warehouse_ids: [],
    substore_ids: [],
    lubebay_ids: [],
  })
  const [allWarehouses, setAllWarehouses] = useState<Entity[]>([])
  const [allSubstores, setAllSubstores] = useState<Entity[]>([])
  const [allLubebays, setAllLubebays] = useState<Entity[]>([])
  const [loadingEntities, setLoadingEntities] = useState(false)

  // Fetch users from API
  const fetchUsers = useCallback(async () => {
    setIsLoading(true)
    setErrorMessage('')

    try {
      const params: any = {
        page: currentPage,
        page_size: pageSize,
      }
      if (searchTerm) params.search = searchTerm
      if (roleFilter !== 'all') params.role = roleFilter
      if (statusFilter !== 'all') params.is_active = statusFilter === 'active'
      if (departmentFilter !== 'all') params.department = departmentFilter
      if (employeeTypeFilter === 'employees') params.has_employee_id = 'true'
      if (employeeTypeFilter === 'non-employees') params.has_employee_id = 'false'

      const response = await api.getUsers(params)

      // Handle both paginated and non-paginated responses
      // Backend returns: { paginator: { count, page, total_pages, ... }, results: [...] }
      if (Array.isArray(response)) {
        setUsers(response)
        setTotalCount(response.length)
      } else if (response.results) {
        setUsers(response.results)
        // Check for count in paginator object (custom pagination) or at top level (standard DRF)
        const count = response.paginator?.count ?? response.count ?? response.results.length
        setTotalCount(count)
      } else {
        setUsers([])
        setTotalCount(0)
      }

      // Fetch total active/inactive counts separately (without pagination)
      try {
        const [activeResponse, inactiveResponse] = await Promise.all([
          api.getUsers({ is_active: true, page_size: 1 }),
          api.getUsers({ is_active: false, page_size: 1 }),
        ])
        // Handle both custom pagination (paginator.count) and standard DRF (count)
        const getCount = (resp: any) => {
          if (Array.isArray(resp)) return resp.length
          return resp.paginator?.count ?? resp.count ?? 0
        }
        setTotalActiveCount(getCount(activeResponse))
        setTotalInactiveCount(getCount(inactiveResponse))
      } catch (statsError) {
        // If stats fail, calculate from current page (fallback)
        console.warn('Failed to fetch user stats:', statsError)
      }
    } catch (error: any) {
      console.error('Error fetching users:', error)
      setErrorMessage(error.message || 'Failed to load users')
      setUsers([])
    } finally {
      setIsLoading(false)
    }
  }, [searchTerm, roleFilter, statusFilter, departmentFilter, employeeTypeFilter, currentPage, pageSize])

  useEffect(() => {
    fetchUsers()
  }, [fetchUsers])

  // Fetch available roles from backend
  useEffect(() => {
    const fetchRoles = async () => {
      try {
        const response = await api.getRoles({ is_active: true })
        const roles = Array.isArray(response) ? response : response.results || []

        // Transform backend roles to frontend format
        const transformedRoles = roles.map((role: any) => ({
          value: role.name,
          label: role.name,
        }))

        setAvailableRoles(transformedRoles)
      } catch (error) {
        console.error('Failed to fetch roles:', error)
        // Keep using default roles on error
      }
    }

    fetchRoles()
  }, [])

  // Fetch available departments from backend
  useEffect(() => {
    const fetchDepartments = async () => {
      try {
        const response = await api.getDepartments({ is_active: true })
        const departments = Array.isArray(response) ? response : response.results || []

        // Transform backend departments to frontend format
        const transformedDepartments = departments.map((dept: any) => ({
          value: dept.id,
          label: dept.name,
        }))

        setAvailableDepartments(transformedDepartments)
      } catch (error) {
        console.error('Failed to fetch departments:', error)
      }
    }

    fetchDepartments()
  }, [])

  // Debounce search and reset to page 1 when filters change
  useEffect(() => {
    setCurrentPage(1)
  }, [searchTerm, roleFilter, statusFilter, departmentFilter, employeeTypeFilter])

  const showSuccess = (message: string) => {
    setSuccessMessage(message)
    setTimeout(() => setSuccessMessage(''), 3000)
  }

  const showError = (message: string) => {
    setErrorMessage(message)
    setTimeout(() => setErrorMessage(''), 5000)
  }

  const formatDateTime = (dateString: string) => {
    if (!dateString || dateString === 'null' || dateString === '') return 'Not set'

    const date = new Date(dateString)
    if (isNaN(date.getTime())) return 'Date not available'

    return date.toLocaleString('en-NG', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    })
  }

  const getRoleLabel = (role: string) => {
    const roleObj = availableRoles.find(r => r.value === role)
    return roleObj ? roleObj.label : role
  }

  // Calculate summary stats and pagination
  const totalPages = Math.ceil(totalCount / pageSize)
  const startRecord = totalCount > 0 ? (currentPage - 1) * pageSize + 1 : 0
  const endRecord = Math.min(currentPage * pageSize, totalCount)

  const handleView = (user: User) => {
    router.push(`/settings/users/${user.id}`)
  }

  const splitFullName = (fullName: string) => {
    const parts = fullName.trim().split(' ')
    if (parts.length === 1) {
      return { first_name: parts[0], last_name: '' }
    }
    const first_name = parts[0]
    const last_name = parts.slice(1).join(' ')
    return { first_name, last_name }
  }

  const handleEdit = (user: User) => {
    console.log('Edit user:', user) // Debug log
    setSelectedUser(user)

    // Split full_name into first_name and last_name since API doesn't provide them separately
    const { first_name, last_name } = splitFullName(user.full_name || '')

    const formData = {
      first_name: first_name,
      last_name: last_name,
      phone: user.phone || '',
      roles: user.roles || [],  // Multi-role support
      department: user.department,
      employee_id: user.employee_id || '',
      is_active: user.is_active,
    }
    console.log('Edit form data:', formData) // Debug log
    setEditForm(formData)
    setShowEditModal(true)
  }

  const handleDelete = async (userId: number) => {
    if (!(await confirmAction({ title: 'Delete user', message: 'Delete this user? This cannot be undone.', confirmText: 'Delete', variant: 'danger' }))) {
      return
    }

    try {
      setIsSaving(true)
      await api.deleteUser(userId)
      showSuccess('User deleted successfully')
      fetchUsers()
    } catch (error: any) {
      showError(error.message || 'Failed to delete user')
    } finally {
      setIsSaving(false)
    }
  }

  const handleBulkDelete = async () => {
    try {
      setIsBulkDeleting(true)
      const ids = selection.selectedIds as number[]

      // Delete users one by one (or use bulk delete API if available)
      let successCount = 0
      let failCount = 0

      for (const id of ids) {
        try {
          await api.deleteUser(id)
          successCount++
        } catch {
          failCount++
        }
      }

      setShowBulkDeleteModal(false)
      selection.clearSelection()

      if (failCount > 0) {
        showError(`Deleted ${successCount} users. ${failCount} failed.`)
      } else {
        showSuccess(`Successfully deleted ${successCount} users`)
      }

      fetchUsers()
    } catch (error: any) {
      showError(error.message || 'Failed to delete users')
    } finally {
      setIsBulkDeleting(false)
    }
  }

  const handleToggleStatus = async (user: User) => {
    const action = user.is_active ? 'deactivate' : 'activate'
    if (!(await confirmAction({ title: `${action[0].toUpperCase()}${action.slice(1)} user`, message: `Are you sure you want to ${action} this user?`, confirmText: action[0].toUpperCase() + action.slice(1) }))) {
      return
    }

    try {
      setIsSaving(true)
      if (user.is_active) {
        await api.deactivateUser(user.id)
      } else {
        await api.activateUser(user.id)
      }
      showSuccess(`User ${action}d successfully`)
      fetchUsers()
    } catch (error: any) {
      showError(error.message || `Failed to ${action} user`)
    } finally {
      setIsSaving(false)
    }
  }

  const handleCreateUser = async () => {
    // Name, email and role are enough: with no password the server makes one and emails it.
    if (!newUserForm.email || !newUserForm.first_name || !newUserForm.last_name) {
      showError('Please fill in the name and email')
      return
    }
    if (newUserForm.roles.length === 0) {
      showError('Pick at least one role - a user with no role sees nothing')
      return
    }

    const password = newUserForm.password.trim()
    if (password) {
      if (password !== newUserForm.confirm_password.trim()) {
        showError('Passwords do not match')
        return
      }
      if (password.length < 8) {
        showError('Password must be at least 8 characters')
        return
      }
    }

    try {
      setIsSaving(true)
      const { password: _p, confirm_password: _c, ...rest } = newUserForm
      await api.createUser(password ? { ...rest, password, confirm_password: password } : rest)
      showSuccess(password
        ? 'User created.'
        : 'User created. Their sign-in password has been emailed to them.')
      setShowAddModal(false)
      setNewUserForm(initialNewUserForm)
      fetchUsers()
    } catch (error: any) {
      showError(error.message || 'Failed to create user')
    } finally {
      setIsSaving(false)
    }
  }

  const handleUpdateUser = async () => {
    if (!selectedUser || !editForm) return

    try {
      setIsSaving(true)
      const cleanedForm = { ...editForm, phone: editForm.phone ?? undefined }
      await api.updateUser(selectedUser.id, cleanedForm as any)
      showSuccess('User updated successfully')
      setShowEditModal(false)
      setEditForm(null)
      setSelectedUser(null)
      fetchUsers()
    } catch (error: any) {
      showError(error.message || 'Failed to update user')
    } finally {
      setIsSaving(false)
    }
  }

  // Generate a random password
  const generatePassword = () => {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!@#$%'
    // crypto, not Math.random: account passwords must not be predictable
    const bytes = crypto.getRandomValues(new Uint32Array(12))
    let password = ''
    for (let i = 0; i < bytes.length; i++) {
      password += chars.charAt(bytes[i] % chars.length)
    }
    setNewUserForm({
      ...newUserForm,
      password,
      confirm_password: password
    })
  }

  // Entity Access Management
  const fetchAllEntities = async () => {
    setLoadingEntities(true)
    try {
      const [warehousesRes, substoresRes, lubebaysRes] = await Promise.all([
        api.getWarehouses({ is_active: true }).catch(() => []),
        api.getSubstores({ is_active: true }).catch(() => []),
        api.getLubebays({ is_active: true }).catch(() => []),
      ])

      // Handle paginated responses
      const warehouses = Array.isArray(warehousesRes) ? warehousesRes : (warehousesRes as any)?.results || []
      const substores = Array.isArray(substoresRes) ? substoresRes : (substoresRes as any)?.results || []
      const lubebays = Array.isArray(lubebaysRes) ? lubebaysRes : (lubebaysRes as any)?.results || []

      setAllWarehouses(warehouses)
      setAllSubstores(substores)
      setAllLubebays(lubebays)
    } catch (error) {
      console.error('Error fetching entities:', error)
    } finally {
      setLoadingEntities(false)
    }
  }

  const handleOpenEntityAccess = async (user: User) => {
    setEntityAccessUser(user)
    setLoadingEntities(true)
    setShowEntityAccessModal(true)

    try {
      // Fetch all available entities
      await fetchAllEntities()

      // Fetch user's current entity access
      const userAccess = await api.getUserEntityAccess(user.id)

      setEntityAccessForm({
        has_all_warehouse_access: userAccess.has_all_warehouse_access || false,
        has_all_substore_access: userAccess.has_all_substore_access || false,
        has_all_lubebay_access: userAccess.has_all_lubebay_access || false,
        warehouse_ids: (userAccess.accessible_warehouses || []).map((w: Entity) => w.id),
        substore_ids: (userAccess.accessible_substores || []).map((s: Entity) => s.id),
        lubebay_ids: (userAccess.accessible_lubebays || []).map((l: Entity) => l.id),
      })
    } catch (error: any) {
      showError(error.message || 'Failed to load entity access')
      setShowEntityAccessModal(false)
    } finally {
      setLoadingEntities(false)
    }
  }

  const handleSaveEntityAccess = async () => {
    if (!entityAccessUser) return

    try {
      setIsSaving(true)
      await api.updateUserEntityAccess(entityAccessUser.id, entityAccessForm)
      showSuccess('Entity access updated successfully')
      setShowEntityAccessModal(false)
      setEntityAccessUser(null)
      fetchUsers()
    } catch (error: any) {
      showError(error.message || 'Failed to update entity access')
    } finally {
      setIsSaving(false)
    }
  }

  const toggleEntityId = (type: 'warehouse_ids' | 'substore_ids' | 'lubebay_ids', id: number) => {
    setEntityAccessForm(prev => ({
      ...prev,
      [type]: prev[type].includes(id)
        ? prev[type].filter(i => i !== id)
        : [...prev[type], id]
    }))
  }

  return (
    <AppLayout>
      <div className="p-6 space-y-6">
        {/* Success Message */}
        {successMessage && (
          <div className="bg-green-50 border border-green-200 rounded-lg p-4 flex items-center">
            <div className="h-2 w-2 bg-green-500 rounded-full mr-3"></div>
            <p className="text-green-800 font-medium">{successMessage}</p>
          </div>
        )}

        {/* Error Message */}
        {errorMessage && (
          <div className="bg-red-50 border border-red-200 rounded-lg p-4 flex items-center">
            <div className="h-2 w-2 bg-red-500 rounded-full mr-3"></div>
            <p className="text-red-800 font-medium">{errorMessage}</p>
          </div>
        )}

        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">User & Employee Management</h1>
            <p className="text-gray-600">Manage system users, company employees, roles, and access permissions</p>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" onClick={fetchUsers} disabled={isLoading}>
              <RefreshCw className={`h-4 w-4 mr-2 ${isLoading ? 'animate-spin' : ''}`} />
              Refresh
            </Button>
            {can('authentication.add_user') && (
            <Button className="mofad-btn-primary" onClick={() => setShowAddModal(true)}>
              <Plus className="h-4 w-4 mr-2" />
              Add User
            </Button>
            )}
          </div>
        </div>

        {/* Stats Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          <div className="mofad-card">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-600">Total Users</p>
                <p className="text-2xl font-bold text-gray-900">{totalCount}</p>
              </div>
              <div className="w-10 h-10 bg-blue-100 rounded-lg flex items-center justify-center">
                <Users className="h-5 w-5 text-blue-600" />
              </div>
            </div>
          </div>

          <div className="mofad-card">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-600">Active Users</p>
                <p className="text-2xl font-bold text-green-600">{totalActiveCount}</p>
              </div>
              <div className="w-10 h-10 bg-green-100 rounded-lg flex items-center justify-center">
                <UserCheck className="h-5 w-5 text-green-600" />
              </div>
            </div>
          </div>

          <div className="mofad-card">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-600">Inactive Users</p>
                <p className="text-2xl font-bold text-red-600">{totalInactiveCount}</p>
              </div>
              <div className="w-10 h-10 bg-red-100 rounded-lg flex items-center justify-center">
                <UserX className="h-5 w-5 text-red-600" />
              </div>
            </div>
          </div>

          <div className="mofad-card">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-600">Departments</p>
                <p className="text-2xl font-bold text-purple-600">
                  {new Set(users.map(u => u.department_details?.id).filter(Boolean)).size}
                </p>
              </div>
              <div className="w-10 h-10 bg-purple-100 rounded-lg flex items-center justify-center">
                <Shield className="h-5 w-5 text-purple-600" />
              </div>
            </div>
          </div>
        </div>

        {/* Filters */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-400" />
            <input
              type="text"
              placeholder="Search users..."
              className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>

          <select
            className="px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent"
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
          >
            <option value="all">All Roles</option>
            {availableRoles.map(role => (
              <option key={role.value} value={role.value}>{role.label}</option>
            ))}
          </select>

          <select
            className="px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="all">All Status</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </select>

          <select
            className="px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent"
            value={departmentFilter}
            onChange={(e) => setDepartmentFilter(e.target.value)}
          >
            <option value="all">All Departments</option>
            {availableDepartments.map(dept => (
              <option key={dept.value} value={dept.value}>{dept.label}</option>
            ))}
          </select>

          <select
            className="px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent"
            value={employeeTypeFilter}
            onChange={(e) => setEmployeeTypeFilter(e.target.value)}
          >
            <option value="all">All Users</option>
            <option value="employees">Employees Only</option>
            <option value="non-employees">System Users Only</option>
          </select>

          <Button variant="outline" disabled>
            Export Users
          </Button>
        </div>

        {/* Users Table */}
        <div className="bg-white rounded-lg shadow overflow-hidden">
          {isLoading ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="h-8 w-8 animate-spin text-green-500" />
              <span className="ml-2 text-gray-600">Loading users...</span>
            </div>
          ) : users.length === 0 ? (
            <div className="text-center py-12">
              <Users className="h-12 w-12 text-gray-400 mx-auto mb-4" />
              <p className="text-gray-500">No users found matching your criteria.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-gray-50 border-b border-gray-200">
                  <tr>
                    <th className="w-12 px-4 py-3">
                      <Checkbox
                        checked={selection.isAllSelected(users)}
                        indeterminate={selection.isPartiallySelected(users)}
                        onChange={() => selection.toggleAll(users)}
                      />
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Name
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Email
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Role
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Department
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Date Joined
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-gray-200">
                  {users.map((user) => (
                    <tr key={user.id} className={`hover:bg-gray-50 transition-colors ${selection.isSelected(user.id) ? 'bg-green-50' : ''}`}>
                      <td className="px-4 py-3" onClick={(e) => e.stopPropagation()}>
                        <Checkbox
                          checked={selection.isSelected(user.id)}
                          onChange={() => selection.toggle(user.id)}
                        />
                      </td>
                      <td className="px-6 py-3">
                        <div className="text-sm font-medium text-gray-900">{user.full_name}</div>
                        {user.employee_id && (
                          <div className="text-xs text-gray-500 mt-0.5">ID: {user.employee_id}</div>
                        )}
                      </td>
                      <td className="px-6 py-3">
                        <div className="text-sm text-gray-900">{user.email}</div>
                      </td>
                      <td className="px-6 py-3">
                        <div className="flex flex-wrap gap-1">
                          {user.roles && user.roles.length > 0 ? (
                            user.roles.map((roleName, index) => (
                              <span
                                key={index}
                                className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
                                  index === 0
                                    ? 'bg-green-100 text-green-800'
                                    : 'bg-blue-100 text-blue-800'
                                }`}
                              >
                                {getRoleLabel(roleName)}
                              </span>
                            ))
                          ) : user.role ? (
                            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-green-100 text-green-800">
                              {getRoleLabel(user.role)}
                            </span>
                          ) : (
                            <span className="text-sm text-gray-400">No role</span>
                          )}
                        </div>
                      </td>
                      <td className="px-6 py-3">
                        <div className="text-sm text-gray-900">{user.department_details?.name || '-'}</div>
                      </td>
                      <td className="px-6 py-3 whitespace-nowrap">
                        <div className="text-sm text-gray-900">{formatDateTime(user.date_joined)}</div>
                      </td>
                      <td className="px-6 py-3 whitespace-nowrap">
                        <div className="flex items-center space-x-1">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleView(user)}
                            className="text-gray-600 hover:text-gray-900"
                            title="View Details"
                          >
                            <Eye className="h-4 w-4" />
                          </Button>
                          {can('authentication.change_user') && (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleEdit(user)}
                            className="text-blue-600 hover:text-blue-700"
                            title="Edit User"
                          >
                            <Edit className="h-4 w-4" />
                          </Button>
                          )}
                          {can('authentication.change_user') && (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleToggleStatus(user)}
                            className={user.is_active ? "text-yellow-600 hover:text-yellow-700" : "text-green-600 hover:text-green-700"}
                            title={user.is_active ? "Deactivate" : "Activate"}
                          >
                            {user.is_active ? <UserX className="h-4 w-4" /> : <UserCheck className="h-4 w-4" />}
                          </Button>
                          )}
                          {can('authentication.change_user') && (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleOpenEntityAccess(user)}
                            className="text-purple-600 hover:text-purple-700"
                            title="Manage Access"
                          >
                            <MapPin className="h-4 w-4" />
                          </Button>
                          )}
                          {can('authentication.delete_user') && (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleDelete(user.id)}
                            className="text-red-600 hover:text-red-700"
                            title="Delete User"
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Pagination */}
          {totalCount > 0 && (
            <div className="px-6 py-4 border-t border-gray-200 flex flex-col sm:flex-row items-center justify-between gap-4">
              <div className="text-sm text-gray-600">
                Showing {startRecord} to {endRecord} of {totalCount} users
              </div>
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setCurrentPage(1)}
                  disabled={currentPage === 1 || isLoading}
                >
                  First
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                  disabled={currentPage === 1 || isLoading}
                >
                  Previous
                </Button>
                <div className="flex items-center gap-1">
                  {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                    let pageNum: number
                    if (totalPages <= 5) {
                      pageNum = i + 1
                    } else if (currentPage <= 3) {
                      pageNum = i + 1
                    } else if (currentPage >= totalPages - 2) {
                      pageNum = totalPages - 4 + i
                    } else {
                      pageNum = currentPage - 2 + i
                    }
                    return (
                      <Button
                        key={pageNum}
                        variant={currentPage === pageNum ? "default" : "outline"}
                        size="sm"
                        onClick={() => setCurrentPage(pageNum)}
                        disabled={isLoading}
                        className={currentPage === pageNum ? "bg-green-500 hover:bg-green-600" : ""}
                      >
                        {pageNum}
                      </Button>
                    )
                  })}
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                  disabled={currentPage === totalPages || isLoading}
                >
                  Next
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setCurrentPage(totalPages)}
                  disabled={currentPage === totalPages || isLoading}
                >
                  Last
                </Button>
              </div>
            </div>
          )}
        </div>

        {/* Add User Modal */}
        {showAddModal && (
          <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
            <div className="bg-white rounded-lg p-6 w-full max-w-2xl max-h-[90vh] overflow-y-auto">
              <h3 className="text-lg font-bold mb-4">Add New User</h3>
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">First Name *</label>
                    <input
                      type="text"
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500"
                      value={newUserForm.first_name}
                      onChange={(e) => setNewUserForm({ ...newUserForm, first_name: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Last Name *</label>
                    <input
                      type="text"
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500"
                      value={newUserForm.last_name}
                      onChange={(e) => setNewUserForm({ ...newUserForm, last_name: e.target.value })}
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Email *</label>
                    <input
                      type="email"
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500"
                      value={newUserForm.email}
                      onChange={(e) => setNewUserForm({ ...newUserForm, email: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Phone</label>
                    <input
                      type="tel"
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500"
                      value={newUserForm.phone}
                      onChange={(e) => setNewUserForm({ ...newUserForm, phone: e.target.value })}
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Password (optional)</label>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        className="flex-1 px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500"
                        value={newUserForm.password}
                        onChange={(e) => setNewUserForm({ ...newUserForm, password: e.target.value })}
                        placeholder="Leave blank to email one"
                      />
                      <Button variant="outline" onClick={generatePassword} type="button">
                        Generate
                      </Button>
                    </div>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Confirm Password</label>
                    <input
                      type="text"
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500"
                      value={newUserForm.confirm_password}
                      onChange={(e) => setNewUserForm({ ...newUserForm, confirm_password: e.target.value })}
                    />
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">Roles * (what they see and can do)</label>
                    <div className="border border-gray-300 rounded-lg p-3 max-h-48 overflow-y-auto space-y-2">
                      {availableRoles.map(role => (
                        <label key={role.value} className="flex items-center space-x-2 cursor-pointer hover:bg-gray-50 p-2 rounded">
                          <input
                            type="checkbox"
                            className="rounded border-gray-300 text-green-600 focus:ring-green-500"
                            checked={newUserForm.roles.includes(role.value)}
                            onChange={(e) => {
                              if (e.target.checked) {
                                setNewUserForm({ ...newUserForm, roles: [...newUserForm.roles, role.value] })
                              } else {
                                setNewUserForm({ ...newUserForm, roles: newUserForm.roles.filter(r => r !== role.value) })
                              }
                            }}
                          />
                          <span className="text-sm text-gray-700">{role.label}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Department</label>
                    <select
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500"
                      value={newUserForm.department}
                      onChange={(e) => setNewUserForm({ ...newUserForm, department: e.target.value })}
                    >
                      <option value="">Select Department</option>
                      {availableDepartments.map(dept => (
                        <option key={dept.value} value={dept.value}>{dept.label}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Employee ID</label>
                    <input
                      type="text"
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500"
                      value={newUserForm.employee_id}
                      onChange={(e) => setNewUserForm({ ...newUserForm, employee_id: e.target.value })}
                      placeholder="e.g. MOFAD-001"
                    />
                  </div>
                </div>
                <div className="flex items-center">
                  <input
                    type="checkbox"
                    id="send_welcome_email"
                    checked={newUserForm.send_welcome_email}
                    onChange={(e) => setNewUserForm({ ...newUserForm, send_welcome_email: e.target.checked })}
                    className="rounded border-gray-300 text-green-600 focus:ring-green-500"
                  />
                  <label htmlFor="send_welcome_email" className="ml-2 text-sm text-gray-700">
                    Send welcome email with login credentials
                  </label>
                </div>
              </div>
              <div className="flex gap-2 justify-end mt-6">
                <Button variant="outline" onClick={() => {
                  setShowAddModal(false)
                  setNewUserForm(initialNewUserForm)
                }}>
                  Cancel
                </Button>
                <Button className="mofad-btn-primary" onClick={handleCreateUser} disabled={isSaving}>
                  {isSaving ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin mr-2" />
                      Creating...
                    </>
                  ) : (
                    'Create User'
                  )}
                </Button>
              </div>
            </div>
          </div>
        )}

        {/* Edit User Modal */}
        {showEditModal && editForm && selectedUser && (
          <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
            <div className="bg-white rounded-lg p-6 w-full max-w-2xl max-h-[90vh] overflow-y-auto">
              <h3 className="text-lg font-bold mb-4">Edit User - {selectedUser.full_name}</h3>
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">First Name</label>
                    <input
                      type="text"
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500"
                      value={editForm.first_name || ''}
                      onChange={(e) => setEditForm({ ...editForm, first_name: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Last Name</label>
                    <input
                      type="text"
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500"
                      value={editForm.last_name || ''}
                      onChange={(e) => setEditForm({ ...editForm, last_name: e.target.value })}
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Phone</label>
                    <input
                      type="tel"
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500"
                      value={editForm.phone || ''}
                      onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Employee ID</label>
                    <input
                      type="text"
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500"
                      value={editForm.employee_id || ''}
                      onChange={(e) => setEditForm({ ...editForm, employee_id: e.target.value })}
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">Roles (Select multiple)</label>
                    <div className="border border-gray-300 rounded-lg p-3 max-h-48 overflow-y-auto space-y-2">
                      {availableRoles.map(role => (
                        <label key={role.value} className="flex items-center space-x-2 cursor-pointer hover:bg-gray-50 p-2 rounded">
                          <input
                            type="checkbox"
                            className="rounded border-gray-300 text-green-600 focus:ring-green-500"
                            checked={(editForm.roles || []).includes(role.value)}
                            onChange={(e) => {
                              const currentRoles = editForm.roles || []
                              if (e.target.checked) {
                                setEditForm({ ...editForm, roles: [...currentRoles, role.value] })
                              } else {
                                setEditForm({ ...editForm, roles: currentRoles.filter(r => r !== role.value) })
                              }
                            }}
                          />
                          <span className="text-sm text-gray-700">{role.label}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Department</label>
                    <select
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500"
                      value={editForm.department || ''}
                      onChange={(e) => setEditForm({ ...editForm, department: e.target.value ? parseInt(e.target.value) : null })}
                    >
                      <option value="">Select Department</option>
                      {availableDepartments.map(dept => (
                        <option key={dept.value} value={dept.value}>{dept.label}</option>
                      ))}
                    </select>
                  </div>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Status</label>
                  <select
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500"
                    value={editForm.is_active ? 'active' : 'inactive'}
                    onChange={(e) => setEditForm({ ...editForm, is_active: e.target.value === 'active' })}
                  >
                    <option value="active">Active</option>
                    <option value="inactive">Inactive</option>
                  </select>
                </div>
              </div>
              <div className="flex gap-2 justify-end mt-6">
                <Button variant="outline" onClick={() => {
                  setShowEditModal(false)
                  setEditForm(null)
                  setSelectedUser(null)
                }}>
                  Cancel
                </Button>
                <Button className="mofad-btn-primary" onClick={handleUpdateUser} disabled={isSaving}>
                  {isSaving ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin mr-2" />
                      Updating...
                    </>
                  ) : (
                    'Update User'
                  )}
                </Button>
              </div>
            </div>
          </div>
        )}

        {/* Entity Access Modal */}
        {showEntityAccessModal && entityAccessUser && (
          <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
            <div className="bg-white rounded-lg p-6 w-full max-w-4xl max-h-[90vh] overflow-y-auto">
              <h3 className="text-lg font-bold mb-4 flex items-center">
                <MapPin className="h-5 w-5 mr-2 text-blue-600" />
                Entity Access - {entityAccessUser.full_name}
              </h3>
              <p className="text-sm text-gray-600 mb-6">
                Configure which warehouses, substores, and lubebays this user can access.
              </p>

              {loadingEntities ? (
                <div className="flex items-center justify-center py-12">
                  <Loader2 className="h-8 w-8 animate-spin text-green-500" />
                  <span className="ml-2 text-gray-600">Loading entities...</span>
                </div>
              ) : (
                <div className="space-y-6">
                  {/* Warehouses Section */}
                  <div className="border rounded-lg p-4">
                    <div className="flex items-center justify-between mb-4">
                      <div className="flex items-center">
                        <Building className="h-5 w-5 mr-2 text-gray-600" />
                        <h4 className="font-semibold">Warehouses</h4>
                        <span className="ml-2 text-sm text-gray-500">
                          ({entityAccessForm.has_all_warehouse_access ? 'All' : entityAccessForm.warehouse_ids.length} selected)
                        </span>
                      </div>
                      <label className="flex items-center">
                        <input
                          type="checkbox"
                          checked={entityAccessForm.has_all_warehouse_access}
                          onChange={(e) => setEntityAccessForm(prev => ({
                            ...prev,
                            has_all_warehouse_access: e.target.checked,
                            warehouse_ids: e.target.checked ? [] : prev.warehouse_ids
                          }))}
                          className="rounded border-gray-300 text-green-600 focus:ring-green-500 mr-2"
                        />
                        <span className="text-sm font-medium">Access to all warehouses</span>
                      </label>
                    </div>
                    {!entityAccessForm.has_all_warehouse_access && (
                      <div className="grid grid-cols-2 md:grid-cols-3 gap-2 max-h-40 overflow-y-auto">
                        {allWarehouses.length === 0 ? (
                          <p className="text-sm text-gray-500 col-span-3">No warehouses available</p>
                        ) : (
                          allWarehouses.map(warehouse => (
                            <label key={warehouse.id} className="flex items-center p-2 hover:bg-gray-50 rounded cursor-pointer">
                              <input
                                type="checkbox"
                                checked={entityAccessForm.warehouse_ids.includes(warehouse.id)}
                                onChange={() => toggleEntityId('warehouse_ids', warehouse.id)}
                                className="rounded border-gray-300 text-green-600 focus:ring-green-500 mr-2"
                              />
                              <span className="text-sm">{warehouse.name}</span>
                              {warehouse.code && (
                                <span className="ml-1 text-xs text-gray-400">({warehouse.code})</span>
                              )}
                            </label>
                          ))
                        )}
                      </div>
                    )}
                  </div>

                  {/* Substores Section */}
                  <div className="border rounded-lg p-4">
                    <div className="flex items-center justify-between mb-4">
                      <div className="flex items-center">
                        <Store className="h-5 w-5 mr-2 text-gray-600" />
                        <h4 className="font-semibold">Substores</h4>
                        <span className="ml-2 text-sm text-gray-500">
                          ({entityAccessForm.has_all_substore_access ? 'All' : entityAccessForm.substore_ids.length} selected)
                        </span>
                      </div>
                      <label className="flex items-center">
                        <input
                          type="checkbox"
                          checked={entityAccessForm.has_all_substore_access}
                          onChange={(e) => setEntityAccessForm(prev => ({
                            ...prev,
                            has_all_substore_access: e.target.checked,
                            substore_ids: e.target.checked ? [] : prev.substore_ids
                          }))}
                          className="rounded border-gray-300 text-green-600 focus:ring-green-500 mr-2"
                        />
                        <span className="text-sm font-medium">Access to all substores</span>
                      </label>
                    </div>
                    {!entityAccessForm.has_all_substore_access && (
                      <div className="grid grid-cols-2 md:grid-cols-3 gap-2 max-h-40 overflow-y-auto">
                        {allSubstores.length === 0 ? (
                          <p className="text-sm text-gray-500 col-span-3">No substores available</p>
                        ) : (
                          allSubstores.map(substore => (
                            <label key={substore.id} className="flex items-center p-2 hover:bg-gray-50 rounded cursor-pointer">
                              <input
                                type="checkbox"
                                checked={entityAccessForm.substore_ids.includes(substore.id)}
                                onChange={() => toggleEntityId('substore_ids', substore.id)}
                                className="rounded border-gray-300 text-green-600 focus:ring-green-500 mr-2"
                              />
                              <span className="text-sm">{substore.name}</span>
                              {substore.code && (
                                <span className="ml-1 text-xs text-gray-400">({substore.code})</span>
                              )}
                            </label>
                          ))
                        )}
                      </div>
                    )}
                  </div>

                  {/* Lubebays Section */}
                  <div className="border rounded-lg p-4">
                    <div className="flex items-center justify-between mb-4">
                      <div className="flex items-center">
                        <MapPin className="h-5 w-5 mr-2 text-gray-600" />
                        <h4 className="font-semibold">Lubebays</h4>
                        <span className="ml-2 text-sm text-gray-500">
                          ({entityAccessForm.has_all_lubebay_access ? 'All' : entityAccessForm.lubebay_ids.length} selected)
                        </span>
                      </div>
                      <label className="flex items-center">
                        <input
                          type="checkbox"
                          checked={entityAccessForm.has_all_lubebay_access}
                          onChange={(e) => setEntityAccessForm(prev => ({
                            ...prev,
                            has_all_lubebay_access: e.target.checked,
                            lubebay_ids: e.target.checked ? [] : prev.lubebay_ids
                          }))}
                          className="rounded border-gray-300 text-green-600 focus:ring-green-500 mr-2"
                        />
                        <span className="text-sm font-medium">Access to all lubebays</span>
                      </label>
                    </div>
                    {!entityAccessForm.has_all_lubebay_access && (
                      <div className="grid grid-cols-2 md:grid-cols-3 gap-2 max-h-40 overflow-y-auto">
                        {allLubebays.length === 0 ? (
                          <p className="text-sm text-gray-500 col-span-3">No lubebays available</p>
                        ) : (
                          allLubebays.map(lubebay => (
                            <label key={lubebay.id} className="flex items-center p-2 hover:bg-gray-50 rounded cursor-pointer">
                              <input
                                type="checkbox"
                                checked={entityAccessForm.lubebay_ids.includes(lubebay.id)}
                                onChange={() => toggleEntityId('lubebay_ids', lubebay.id)}
                                className="rounded border-gray-300 text-green-600 focus:ring-green-500 mr-2"
                              />
                              <span className="text-sm">{lubebay.name}</span>
                              {lubebay.code && (
                                <span className="ml-1 text-xs text-gray-400">({lubebay.code})</span>
                              )}
                            </label>
                          ))
                        )}
                      </div>
                    )}
                  </div>
                </div>
              )}

              <div className="flex gap-2 justify-end mt-6">
                <Button variant="outline" onClick={() => {
                  setShowEntityAccessModal(false)
                  setEntityAccessUser(null)
                }}>
                  Cancel
                </Button>
                <Button
                  className="mofad-btn-primary"
                  onClick={handleSaveEntityAccess}
                  disabled={isSaving || loadingEntities}
                >
                  {isSaving ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin mr-2" />
                      Saving...
                    </>
                  ) : (
                    'Save Entity Access'
                  )}
                </Button>
              </div>
            </div>
          </div>
        )}

        {/* Bulk Delete Confirmation Modal */}
        <ConfirmDialog
          open={showBulkDeleteModal}
          onClose={() => setShowBulkDeleteModal(false)}
          onConfirm={handleBulkDelete}
          title="Delete Multiple Users"
          message={`Are you sure you want to delete ${selection.selectedCount} user${selection.selectedCount > 1 ? 's' : ''}? This action cannot be undone.`}
          confirmText={`Delete ${selection.selectedCount} User${selection.selectedCount > 1 ? 's' : ''}`}
          variant="danger"
          isLoading={isBulkDeleting}
        />

        {/* Bulk Action Bar */}
        {can('authentication.delete_user') && (
        <BulkActionBar
          selectedCount={selection.selectedCount}
          onClearSelection={selection.clearSelection}
          onBulkDelete={() => setShowBulkDeleteModal(true)}
          isDeleting={isBulkDeleting}
          entityName="user"
        />
        )}
      </div>
    </AppLayout>
  )
}

export default UsersPage
