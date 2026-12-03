import 'fake-indexeddb/auto'
import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach } from 'vitest'
import { deleteAllData } from '../lib/db'

afterEach(async () => {
  cleanup()
  await deleteAllData()
})
