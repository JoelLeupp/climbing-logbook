import { strToU8, zipSync } from 'fflate'
import { expect, it } from 'vitest'
import { readZip } from '../src/lib/zip.ts'

it('reads stored and compressed files, also with a comment at the end', async () => {
  const zip = zipSync(
    { 'logbook.json': strToU8('{"a":1}'), 'media/ä': [strToU8('film'), { level: 0, extra: { 1000: strToU8('x') } }] },
    { comment: '' },
  )
  const comment = strToU8('made by hand')
  zip[zip.length - 2] = comment.length
  const files = await readZip(new Blob([zip as Uint8Array<ArrayBuffer>, comment as Uint8Array<ArrayBuffer>]))
  expect([...files.keys()]).toEqual(['logbook.json', 'media/ä'])
  expect(await files.get('logbook.json')!.text()).toBe('{"a":1}')
  expect(await files.get('media/ä')!.text()).toBe('film')
})

it('refuses other files', async () => {
  await expect(readZip(new Blob(['not a zip']))).rejects.toThrow('Not a zip file')
})
