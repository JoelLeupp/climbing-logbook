import { inflateSync } from 'fflate'

/**
 * The files in a zip, as pieces of it. Nothing but the table of contents is read into memory, because a
 * backup with videos can be larger than what a phone has.
 */
export async function readZip(zip: Blob): Promise<Map<string, Blob>> {
  const read = async (start: number, end: number) => new DataView(await zip.slice(start, end).arrayBuffer())

  // The end record is 22 bytes long, plus a comment nobody writes but the format allows.
  const tailStart = Math.max(0, zip.size - 22 - 0xffff)
  const tail = await read(tailStart, zip.size)
  let end = tail.byteLength - 22
  while (end >= 0 && tail.getUint32(end, true) !== 0x06054b50) end--
  if (end < 0) throw new Error('Not a zip file')
  const count = tail.getUint16(end + 10, true)
  const tableStart = tail.getUint32(end + 16, true)
  const table = await read(tableStart, tableStart + tail.getUint32(end + 12, true))

  const files = new Map<string, Blob>()
  let at = 0
  for (let index = 0; index < count; index++) {
    const method = table.getUint16(at + 10, true)
    const size = table.getUint32(at + 20, true)
    const nameLength = table.getUint16(at + 28, true)
    const name = new TextDecoder().decode(new Uint8Array(table.buffer, at + 46, nameLength))
    const header = table.getUint32(at + 42, true)
    at += 46 + nameLength + table.getUint16(at + 30, true) + table.getUint16(at + 32, true)

    // The name and extra field in front of the data can differ from the table's.
    const local = await read(header, header + 30)
    const start = header + 30 + local.getUint16(26, true) + local.getUint16(28, true)
    const data = zip.slice(start, start + size)
    if (method === 0) files.set(name, data)
    else if (method === 8) files.set(name, new Blob([inflateSync(new Uint8Array(await data.arrayBuffer())) as Uint8Array<ArrayBuffer>]))
    else throw new Error(`Unknown compression ${method}`)
  }
  return files
}
