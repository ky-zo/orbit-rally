import { setTimeout as wait } from 'node:timers/promises'
import {
  BlobPreconditionFailedError,
  get,
  put,
  type GetCommandOptions,
  type GetBlobResult,
  type PutCommandOptions,
} from '@vercel/blob'
import type { FinishRecord, TimeBoard } from '../shared/records.ts'
import { finishMark, TimeTable, validTrack } from './records.ts'

type Snapshot = Pick<GetBlobResult, 'stream'> & { blob: { etag: string } }
interface Store {
  get(path: string, options: GetCommandOptions): Promise<Snapshot | null>
  put(path: string, body: string, options: PutCommandOptions): Promise<unknown>
}

function pathFor(track: number) {
  if (!validTrack(track)) throw new RangeError('Choose a valid track.')
  return `orbit-rally/v1/track-${track}.json`
}

/** Each function invocation reads and conditionally updates one private track object. */
export class CloudRecords {
  constructor(private readonly store: Store = { get, put }) {}

  private async read(track: number) {
    const file = await this.store.get(pathFor(track), { access: 'private', useCache: false })
    const times = new TimeTable()
    if (file) {
      if (!file.stream || !file.blob.etag) throw new Error('Incomplete leaderboard snapshot')
      times.load(await new Response(file.stream).text(), track)
    }
    return { times, etag: file?.blob.etag }
  }

  async board(track: number, key?: string): Promise<TimeBoard> {
    const { times } = await this.read(track)
    return times.board(track, key)
  }

  async save(record: FinishRecord): Promise<void> {
    const entry = finishMark(record)
    if (!entry) return
    const path = pathFor(entry.track)
    let current = await this.read(entry.track)
    for (let attempt = 0; current.times.merge(entry); attempt++) {
      try {
        await this.store.put(path, current.times.snapshot(), {
          access: 'private',
          addRandomSuffix: false,
          contentType: 'application/json',
          allowOverwrite: !!current.etag,
          ifMatch: current.etag,
        })
        return
      } catch (error) {
        if (attempt >= 7 || (current.etag && !(error instanceof BlobPreconditionFailedError))) throw error
        // Two servers can both see an empty track. A create conflict has no
        // dedicated SDK error, so confirm another writer won before retrying.
        await wait(Math.random() * Math.min(250, 12 * 2 ** attempt))
        current = await this.read(entry.track)
        if (!current.etag) throw error
      }
    }
  }
}
