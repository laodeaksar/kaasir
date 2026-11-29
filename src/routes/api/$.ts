import { createFileRoute } from '@tanstack/react-router'
import { apiApp } from '@/server/api'

const handleApiRequest = async ({ request }: { request: Request }) => {
  return apiApp.fetch(request)
}

export const Route = createFileRoute('/api/$')({
  server: {
    handlers: {
      GET: handleApiRequest,
      POST: handleApiRequest,
      PUT: handleApiRequest,
      PATCH: handleApiRequest,
      DELETE: handleApiRequest,
      OPTIONS: handleApiRequest,
    },
  },
})
