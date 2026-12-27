import Studio from '@/components/Studio'
import { connection } from 'next/server'
import { capabilities } from '@/server/capabilities'

export default async function Page() {
  if (process.env.ATOMS_STATIC === '1') return <Studio live={false} repo="" />
  await connection()
  return <Studio {...capabilities()} />
}
