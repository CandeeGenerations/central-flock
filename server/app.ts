// Sentry is initialised before this module loads (Node's --import preload for the Express entry,
// see package.json), so its instrumentation can patch http/express before they are first used.
import * as Sentry from '@sentry/node'
import cookieParser from 'cookie-parser'
import cors from 'cors'
import express, {type NextFunction, type Request, type Response} from 'express'
import path from 'path'
import {fileURLToPath} from 'url'

import {SandboxBlockedError} from './lib/sandbox.js'
import {UPLOADS_DIR} from './lib/uploads.js'
import {requireAuth} from './middleware/auth.js'
import {webhooksRateLimit} from './middleware/require-internal-secret.js'
import {attendanceRouter} from './routes/attendance.js'
import {authRouter} from './routes/auth.js'
import {calendarPrintRouter} from './routes/calendar-print.js'
import {calendarRouter} from './routes/calendar.js'
import {connectionsCallbackRouter, connectionsRouter} from './routes/connections.js'
import {contactsRouter} from './routes/contacts.js'
import {devotionsRouter} from './routes/devotions.js'
import {draftsRouter} from './routes/drafts.js'
import {eventsStoryRouter} from './routes/events-story.js'
import {fairBoothRouter} from './routes/fair-booth.js'
import {fillAmericaRouter} from './routes/fill-america.js'
import {globalVariablesRouter} from './routes/global-variables.js'
import {groupsRouter} from './routes/groups.js'
import {gwendolynDevotionsRouter} from './routes/gwendolyn-devotions.js'
import {homeRouter} from './routes/home.js'
import {hymnsRouter} from './routes/hymns.js'
import {importRouter} from './routes/import.js'
import {messagesRouter} from './routes/messages.js'
import {musicScheduleScansRouter} from './routes/music-schedule-scans.js'
import {musicSchedulesRouter} from './routes/music-schedules.js'
import {nurserySchedulesRouter} from './routes/nursery-schedules.js'
import {nurseryRouter} from './routes/nursery.js'
import {peopleRouter} from './routes/people.js'
import {prayerSheetRouter} from './routes/prayer-sheet.js'
import {quotesRouter} from './routes/quotes.js'
import {rsvpRouter} from './routes/rsvp.js'
import {schedulesRouter} from './routes/schedules.js'
import {sermonsRouter} from './routes/sermons.js'
import {settingsRouter} from './routes/settings.js'
import {specialsRouter} from './routes/specials.js'
import {statsRouter} from './routes/stats.js'
import {sundaySchoolRollsRouter} from './routes/sunday-school-rolls.js'
import {sundaySchoolStatsRouter} from './routes/sunday-school-stats.js'
import {templatesRouter} from './routes/templates.js'
import {usageRouter} from './routes/usage.js'
import {webhooksRouter} from './routes/webhooks.js'
import {workersNotesRouter} from './routes/workers-notes.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

export interface CreateAppOptions {
  /** Serve dist/ and fall back to index.html for client routes (the legacy Express entry). */
  serveClient?: boolean
}

/**
 * Builds the Express app: every /api, /webhooks and /uploads route. It does not listen and
 * starts nothing; the caller does that (server/index.ts today, the Nitro bridge under Start), and
 * the background work starts from server/startup.ts.
 */
export function createApp({serveClient = false}: CreateAppOptions = {}) {
  const app = express()

  app.use(cors({origin: true, credentials: true}))
  app.use(express.json({limit: '20mb'}))
  app.use(cookieParser())

  // Auth routes (unprotected)
  app.use('/api/auth', authRouter)

  // Internal webhooks (unprotected by session auth; gated by X-Internal-Secret)
  app.use('/webhooks', webhooksRateLimit, webhooksRouter)

  // OAuth redirects for Connections (unprotected; authenticated by single-use `state`)
  app.use('/api/connections', connectionsCallbackRouter)

  // Auth middleware — before all other /api routes
  app.use('/api', requireAuth)

  // API routes
  app.use('/api/people', peopleRouter)
  app.use('/api/prayer-sheet', prayerSheetRouter)
  app.use('/api/groups', groupsRouter)
  app.use('/api/messages', messagesRouter)
  app.use('/api/drafts', draftsRouter)
  app.use('/api/templates', templatesRouter)
  app.use('/api/global-variables', globalVariablesRouter)
  app.use('/api/import', importRouter)
  app.use('/api/contacts', contactsRouter)
  app.use('/api/calendar', calendarRouter)
  app.use('/api/calendar-print', calendarPrintRouter)
  app.use('/api/stats', statsRouter)
  app.use('/api/home', homeRouter)
  app.use('/api/devotions', devotionsRouter)
  app.use('/api/gwendolyn-devotions', gwendolynDevotionsRouter)
  app.use('/api/schedules/fair-booth', fairBoothRouter)
  // Before the music-schedules router, whose GET '/:id' would otherwise take '/scans'.
  app.use('/api/schedules/music/scans', musicScheduleScansRouter)
  app.use('/api/schedules/music', musicSchedulesRouter)
  app.use('/api/schedules/workers-notes', workersNotesRouter)
  app.use('/api/schedules/sunday-school-rolls', sundaySchoolRollsRouter)
  app.use('/api/schedules', schedulesRouter)
  app.use('/api/nursery/schedules', nurserySchedulesRouter)
  app.use('/api/nursery', nurseryRouter)
  app.use('/api/quotes', quotesRouter)
  app.use('/api/hymns', hymnsRouter)
  app.use('/api/sermons', sermonsRouter)
  app.use('/api/rsvp', rsvpRouter)
  app.use('/api/attendance', attendanceRouter)
  app.use('/api/sunday-school-stats', sundaySchoolStatsRouter)
  app.use('/api/fill-america', fillAmericaRouter)
  app.use('/api/settings', settingsRouter)
  app.use('/api/connections', connectionsRouter)
  app.use('/api/events-story', eventsStoryRouter)
  app.use('/api/specials', specialsRouter)
  app.use('/api/usage', usageRouter)

  // Serve all uploaded media (scan images, nursery logos, special-music sheets, etc.)
  // Root is configurable via UPLOADS_DIR env var; defaults to ./data/.
  app.use('/uploads', express.static(UPLOADS_DIR))

  // The legacy Express entry serves the built Vite app itself. Under TanStack Start (Nitro) the
  // pages come from Start, and this app only answers /api, /webhooks and /uploads.
  if (serveClient) {
    const distPath = path.join(__dirname, '..', 'dist')
    app.use(express.static(distPath))
    app.get('{*path}', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'))
    })
  }

  // Sentry error handler — must come after all route registrations.
  // Captures any error passed via next(err) or thrown in an async route that propagates.
  // A sandbox refusing an outbound call is expected, not a bug: answer it here, before Sentry's
  // handler, so it is never reported.
  app.use((err: Error, _req: Request, res: Response, next: NextFunction) => {
    if (!(err instanceof SandboxBlockedError)) return next(err)
    res.status(409).json({error: err.message})
  })

  Sentry.setupExpressErrorHandler(app)

  // Final JSON error responder — replaces Express's default HTML error page.
  // Sentry has already captured the exception by this point.
  // Four args required for Express to recognize this as an error handler.
  app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
    console.error('Unhandled error:', err)
    res.status(500).json({error: 'Internal server error'})
  })

  return app
}
