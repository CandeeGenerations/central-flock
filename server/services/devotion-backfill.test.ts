import {describe, expect, it} from 'vitest'

import {
  buildBackfillCandidates,
  descriptionDate,
  findVideoInSearch,
  parseWatchPage,
  titleNumber,
} from './devotion-backfill.js'

let nextId = 1
function row(number: number, extra: Record<string, unknown> = {}) {
  return {
    id: nextId++,
    date: '2024-01-01',
    number,
    devotionType: 'original' as const,
    subcode: null,
    guestSpeaker: null,
    guestNumber: null,
    referencedDevotions: null,
    bibleReference: 'John 3:16',
    songName: null,
    title: null,
    talkingPoints: null,
    youtubeDescription: null,
    facebookDescription: null,
    podcastDescription: null,
    produced: true,
    rendered: true,
    youtube: true,
    facebookInstagram: true,
    podcast: true,
    notes: null,
    flagged: false,
    chainIgnores: null,
    createdAt: '',
    updatedAt: '',
    ...extra,
  }
}

describe('buildBackfillCandidates', () => {
  it('lists missing numbers with the reference the newest revisit gives them', () => {
    const all = [
      row(1),
      row(4),
      row(5, {devotionType: 'revisit', referencedDevotions: '[2]', bibleReference: 'Old ref'}),
      row(6, {devotionType: 'revisit', referencedDevotions: '[5,2]', bibleReference: 'Psalm 23:1'}),
    ]
    expect(buildBackfillCandidates(all as never, '2025-01-01')).toEqual([
      {number: 2, chainReference: 'Psalm 23:1', revisitedBy: [6, 5]},
      {number: 3, chainReference: null, revisitedBy: []},
    ])
  })
})

describe('YouTube page parsing', () => {
  it('reads the number from an upload title', () => {
    expect(titleNumber('From the Shepherd to the Sheep - #108 - CBC')).toBe(108)
    expect(titleNumber('From the Shepherd to the Sheep - #008 - CBC')).toBe(8)
    expect(titleNumber('Sunday service')).toBeNull()
  })

  it('picks the search result whose title has exactly the number', () => {
    const html =
      '{"videoId":"AAAAAAAAAAA","thumbnail":{},"title":{"runs":[{"text":"From the Shepherd to the Sheep - #120 - CBC"}]}}' +
      '{"videoId":"BCVR28Gsy-A","thumbnail":{},"title":{"runs":[{"text":"From the Shepherd to the Sheep - #108 - CBC"}]}}'
    expect(findVideoInSearch(html, 108)).toEqual({
      videoId: 'BCVR28Gsy-A',
      title: 'From the Shepherd to the Sheep - #108 - CBC',
      snippet: null,
    })
    expect(findVideoInSearch(html, 109)).toBeNull()
  })

  it('reads the description snippet of the matching result', () => {
    const html =
      '{"videoRenderer":{"videoId":"BCVR28Gsy-A","title":{"runs":[{"text":"From the Shepherd to the Sheep - #250 - CBC"}]},' +
      '"descriptionSnippet":{"runs":[{"text":"From the Shepherd to the Sheep #revisited\\n\\n#250 - December 3, 2020"}]}}}' +
      '{"videoRenderer":{"videoId":"AAAAAAAAAAA","descriptionSnippet":{"runs":[{"text":"other"}]}}}'
    const found = findVideoInSearch(html, 250)
    expect(found?.snippet).toBe('From the Shepherd to the Sheep #revisited\n\n#250 - December 3, 2020')
    expect(descriptionDate(found!.snippet!)).toBe('2020-12-03')
  })

  it('reads the air date from the description', () => {
    expect(descriptionDate('From the Shepherd to the Sheep\n\n#108  - July 14, 2020\n\nJoin')).toBe('2020-07-14')
    expect(descriptionDate('#250 - December 3, 2020')).toBe('2020-12-03')
    expect(descriptionDate('no date here')).toBeNull()
  })

  it('reads the description, publish date and captions from a watch page', () => {
    const html =
      '"shortDescription":"From the Shepherd to the Sheep #revisited\\n\\n#250 - December 3, 2020",' +
      '"publishDate":"2020-12-03T03:00:02-08:00","playabilityStatus":{"status":"OK"},"captionTracks":[]'
    expect(parseWatchPage(html)).toEqual({
      description: 'From the Shepherd to the Sheep #revisited\n\n#250 - December 3, 2020',
      publishDate: '2020-12-03',
      hasCaptions: true,
    })
  })

  it('falls back to the meta tags when the player data is missing', () => {
    const html =
      '<meta name="description" content="From the Shepherd to the Sheep #108  - July 14, 2020 Join Pastor Weniger&#39;s">' +
      '<meta itemprop="datePublished" content="2020-07-14T03:00:05-07:00">'
    const page = parseWatchPage(html)
    expect(page).toEqual({
      description: "From the Shepherd to the Sheep #108  - July 14, 2020 Join Pastor Weniger's",
      publishDate: '2020-07-14',
      hasCaptions: null,
    })
    expect(descriptionDate(page.description!)).toBe('2020-07-14')
  })
})
