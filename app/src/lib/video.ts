import { toJpeg } from './image.ts'

/** 720p at this rate is about 20 MB a minute. Phones record 5 to 20 times as much. */
const SHORT_EDGE = 720
const BITRATE = 2_500_000
const FRAME_RATE = 30

/**
 * Makes a video small enough to sync, and turns it into H.264, which every browser plays. Phones often
 * record HEVC, which many computers do not. Without a video encoder (old browsers, or plain http in a
 * home network) or when something goes wrong, the video stays as it is.
 */
export async function shrinkVideo(file: File, onprogress: (progress: number) => void, signal: AbortSignal): Promise<Blob> {
  if (!('VideoEncoder' in window)) return file
  try {
    return (await convert(file, onprogress, signal)) ?? file
  } catch (error) {
    if (!signal.aborted) console.warn('Video kept as it is', error)
    return file
  }
}

async function convert(file: File, onprogress: (progress: number) => void, signal: AbortSignal): Promise<Blob | null> {
  // Loaded when the first video is added. Few visits need it.
  const {
    ALL_FORMATS, BlobSource, BufferTarget, Conversion, Input, Mp4OutputFormat, Output, Quality, WebMOutputFormat,
    getFirstEncodableVideoCodec,
  } = await import('mediabunny')
  const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS })
  const track = await input.getPrimaryVideoTrack()
  if (!track) return null
  const [width, height, duration, { averagePacketRate }] = await Promise.all([
    track.getDisplayWidth(),
    track.getDisplayHeight(),
    input.computeDuration(),
    track.computePacketStats(100),
  ])
  const scale = Math.min(1, SHORT_EDGE / Math.min(width, height))
  // Encoders only take even numbers.
  const size = { width: 2 * Math.round((width * scale) / 2), height: 2 * Math.round((height * scale) / 2) }
  const codec = await getFirstEncodableVideoCodec(['avc', 'vp9', 'vp8'], size)
  if (!codec) return null

  const rate = (file.size * 8) / duration
  const small = scale === 1 && rate < 1.5 * BITRATE && (await track.getCodec()) === codec
  const target = new BufferTarget()
  const conversion = await Conversion.init({
    input,
    output: new Output({ target, format: codec === 'avc' ? new Mp4OutputFormat() : new WebMOutputFormat() }),
    tracks: 'primary',
    // A video that is small already is only copied, without loss.
    video: small
      ? {}
      : {
          ...size,
          fit: 'fill',
          codec,
          quality: new Quality({ bitrate: Math.min(BITRATE, rate) }),
          frameRate: averagePacketRate > FRAME_RATE * 1.1 ? FRAME_RATE : undefined,
        },
    // Phones write the place and their model into the file.
    tags: {},
  })
  // Better large than without sound.
  if (!conversion.isValid || conversion.discardedTracks.some(({ track }) => track.isAudioTrack())) return null
  conversion.onProgress = onprogress
  const cancel = () => void conversion.cancel()
  signal.addEventListener('abort', cancel)
  try {
    signal.throwIfAborted()
    await conversion.execute()
  } finally {
    input.dispose()
    signal.removeEventListener('abort', cancel)
  }
  return new Blob([target.buffer!], { type: codec === 'avc' ? 'video/mp4' : 'video/webm' })
}

/** A picture from the start of the video, or null when this device cannot play it. */
export async function posterOf(video: Blob): Promise<Blob | null> {
  const element = document.createElement('video')
  const reached = (event: string) =>
    new Promise((resolve, reject) => {
      element.addEventListener(event, resolve, { once: true })
      element.addEventListener('error', reject, { once: true })
      setTimeout(() => reject(new Error(`No ${event}`)), 10_000)
    })
  element.muted = true
  element.playsInline = true
  element.preload = 'auto'
  const url = URL.createObjectURL(video)
  try {
    const loaded = reached('loadeddata')
    element.src = url
    await loaded
    const found = reached('seeked')
    element.currentTime = Math.min(0.5, element.duration / 2)
    await found
    return await toJpeg(element, element.videoWidth, element.videoHeight, 800, 0.75)
  } catch (error) {
    console.warn('No picture of the video', error, element.error?.message)
    return null
  } finally {
    element.removeAttribute('src')
    element.load()
    URL.revokeObjectURL(url)
  }
}
