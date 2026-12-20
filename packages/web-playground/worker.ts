import { preview } from '../core/preview.ts'
self.onmessage = ({ data }: { data: string }) => self.postMessage(preview(data))
