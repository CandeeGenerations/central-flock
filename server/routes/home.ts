import {and, eq, sql} from 'drizzle-orm'
import {Router} from 'express'

import {db, schema} from '../db/index.js'
import {asyncHandler} from '../lib/route-helpers.js'
import {getHomeSummary} from '../services/home-summary.js'

export const homeRouter = Router()

// GET /api/home
homeRouter.get(
  '/',
  asyncHandler(async (_req, res) => {
    res.json(getHomeSummary())
  }),
)

// POST /api/home/pin
homeRouter.post(
  '/pin',
  asyncHandler(async (req, res) => {
    const {type, itemId} = req.body as {type: string; itemId: number}

    if (!['person', 'group', 'template'].includes(type) || !itemId) {
      res.status(400).json({error: 'type and itemId are required'})
      return
    }

    // Check if already pinned
    const existing = db
      .select()
      .from(schema.pinnedItems)
      .where(
        and(
          eq(schema.pinnedItems.type, type as 'person' | 'group' | 'template'),
          eq(schema.pinnedItems.itemId, itemId),
        ),
      )
      .get()

    if (existing) {
      res.status(409).json({error: 'Item is already pinned'})
      return
    }

    const maxPos = db
      .select({max: sql<number>`coalesce(max(${schema.pinnedItems.position}), 0)`})
      .from(schema.pinnedItems)
      .get()!.max

    const pin = db
      .insert(schema.pinnedItems)
      .values({
        type: type as 'person' | 'group' | 'template',
        itemId,
        position: maxPos + 1,
      })
      .returning()
      .get()

    res.json(pin)
  }),
)

// DELETE /api/home/pin/:id
homeRouter.delete(
  '/pin/:id',
  asyncHandler(async (req, res) => {
    db.delete(schema.pinnedItems)
      .where(eq(schema.pinnedItems.id, Number(req.params.id)))
      .run()
    res.json({success: true})
  }),
)
