declare module 'virtual:doc-index' {
  const entries: { path: string; category: string; title: string; date?: string }[]
  export default entries
}
