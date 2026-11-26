import { redirect } from 'next/navigation'

// The sidebar's "Asset Management" group links here; send it to the asset register.
export default function InventoryManagementIndex() {
  redirect('/admin/inventory-management/assets')
}
