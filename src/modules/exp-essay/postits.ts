import { supabase } from '../../shared/lib/supabase'

export type PostitTopic = { id: string; name: string }
export type PostitNote = { id: string; topic: string; number: number; title: string; body: string; tag: string; date: string; photos: string[] }
export type PostitSource = {
  topics: () => Promise<PostitTopic[]>
  notes: (topic: string) => Promise<PostitNote[]>
}

type NoteRow = { id: string; topic_id: string; registration_number: number; title: string; body: string; tag: string; created_at: string; photo_jpeg: string | null; photo_paths: string[] }

function client() {
  if (!supabase) throw new Error('저장소에 연결할 수 없습니다.')
  return supabase
}

// Reads the owner's 포스트잇 러너 records. Access is decided by the post-it-learner RLS policy.
export function postitSource(owner: string): PostitSource {
  return {
    async topics() {
      const { data, error } = await client().from('learning_topics').select('id,name')
        .eq('owner_id', owner).order('created_at', { ascending: false })
      if (error) throw error
      return data
    },
    async notes(topic) {
      const rows: NoteRow[] = []
      for (let offset = 0; ; offset += 100) {
        const { data, error } = await client().from('learning_notes')
          .select('id,topic_id,registration_number,title,body,tag,created_at,photo_jpeg,photo_paths')
          .eq('owner_id', owner).eq('topic_id', topic)
          .order('created_at', { ascending: false }).order('id').range(offset, offset + 99)
        if (error) throw error
        rows.push(...data as NoteRow[])
        if (data.length < 100) break
      }
      const paths = rows.flatMap(row => row.photo_paths ?? [])
      const urls = new Map<string, string>()
      if (paths.length) {
        // A post-it whose photo cannot be reached still shows its words.
        const { data } = await client().storage.from('post-it-learner-photos').createSignedUrls(paths, 60 * 60 * 12)
        for (const entry of data ?? []) if (entry.path && entry.signedUrl) urls.set(entry.path, entry.signedUrl)
      }
      return rows.map(row => ({
        id: row.id, topic: row.topic_id, number: row.registration_number, body: row.body,
        // A post-it may be a capture or a body with no title.
        title: row.title || row.body.trim().split('\n')[0].slice(0, 60) || `포스트잇 #${row.registration_number}`,
        tag: row.tag, date: row.created_at, 
        photos: [
          ...(row.photo_jpeg ? ['data:image/jpeg;base64,' + row.photo_jpeg] : []),
          ...(row.photo_paths ?? []).flatMap(path => urls.get(path) ?? []),
        ],
      }))
    },
  }
}
