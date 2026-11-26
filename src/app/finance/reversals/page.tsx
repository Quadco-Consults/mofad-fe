import { redirect } from 'next/navigation'

// PRF reversals live on one page (accounts/reversals, backed by /prf-reversal-requests/);
// this route was a mock-data duplicate of it.
export default function FinanceReversalsRedirect() {
  redirect('/accounts/reversals')
}
