import type { OpenIeltsTest } from '../types/exam';
import {
  db,
  deleteTestCascade,
  type OpenIeltsDatabase,
  saveTestWithMedia,
} from '../core/db';
import { adaptExamPayload } from '../core/schemaAdapter';

export const DEMO_READING_ID = 'demo-academic-reading-tidal-mills';
export const DEMO_LISTENING_ID = 'demo-academic-listening-botanical-conservatory';

/**
 * Generate a lightweight, real, standards-compliant 16-bit PCM WAV Blob offline
 * (gentle acoustic chime cues + silent study pacing intervals) so the Listening
 * audio player works 100% locally in any browser without external audio URLs.
 */
export function createDemoListeningWavBlob(
  durationSeconds = 18,
  baseFreqHz = 440,
): Blob {
  const sampleRate = 8000;
  const numSamples = Math.floor(sampleRate * durationSeconds);
  const buffer = new ArrayBuffer(44 + numSamples * 2);
  const view = new DataView(buffer);

  const writeAscii = (offset: number, text: string) => {
    for (let i = 0; i < text.length; i++) {
      view.setUint8(offset + i, text.charCodeAt(i));
    }
  };

  // Standard RIFF/WAVE header (mono, 16-bit PCM, 8 kHz)
  writeAscii(0, 'RIFF');
  view.setUint32(4, 36 + numSamples * 2, true);
  writeAscii(8, 'WAVE');
  writeAscii(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeAscii(36, 'data');
  view.setUint32(40, numSamples * 2, true);

  // Soft two-note chime at start, gentle midpoint cue, and closing chime
  const cues = [
    { start: 0.3, len: 0.7, freq: baseFreqHz },
    { start: 1.05, len: 0.9, freq: baseFreqHz * 1.25 },
    { start: durationSeconds * 0.5, len: 0.5, freq: baseFreqHz * 1.122 },
    { start: Math.max(2.5, durationSeconds - 1.4), len: 0.9, freq: baseFreqHz * 1.5 },
  ];

  for (let i = 0; i < numSamples; i++) {
    const t = i / sampleRate;
    let sample = 0;
    for (const cue of cues) {
      if (t >= cue.start && t <= cue.start + cue.len) {
        const local = t - cue.start;
        const env = Math.sin(Math.PI * (local / cue.len)) ** 1.4;
        sample += Math.sin(2 * Math.PI * cue.freq * local) * 0.22 * env;
      }
    }
    const clamped = Math.max(-1, Math.min(1, sample));
    view.setInt16(44 + i * 2, Math.round(clamped * 32767), true);
  }

  return new Blob([buffer], { type: 'audio/wav' });
}

export function createDemoReadingTest(): OpenIeltsTest {
  return adaptExamPayload(
    {
      id: DEMO_READING_ID,
      skill: 'reading',
      title: 'The Architecture of Ancient Tidal Mills',
      subtitle: 'Built-in Academic Reading Demo · Passage 1 · 12 Questions',
      description:
        'An original academic passage exploring coastal tidal engineering from medieval estuaries to modern marine energy design.',
      durationMinutes: 20,
      sections: [
        {
          sectionNumber: 1,
          title: 'Part 1: The Architecture of Ancient Tidal Mills',
          instructions:
            'You should spend about 20 minutes on Questions 1–12, which are based on the reading passage below.',
          passageHtml: `
            <h2>The Architecture of Ancient Tidal Mills</h2>
            <p><strong>A.</strong> Long before fossil fuels transformed global manufacturing, coastal communities harnessed one of the most predictable forces on Earth: the twice-daily rise and fall of ocean tides. Unlike river watermills, which frequently stalled during summer droughts or winter freezes, tidal mills operated according to lunar schedules that millers could forecast months in advance. Archaeological timber surveys conducted along the Thames estuary and the coast of northern Ireland confirm that engineered tidal impoundments were already grinding grain by the seventh century CE, and fragmentary Roman stonework suggests even earlier Mediterranean experiments.</p>
            <p><strong>B.</strong> The mechanical principle behind a tidal mill was remarkably economical. Builders selected a shallow tidal inlet or marshy creek and erected a low earthen causeway reinforced with oak pilings across its mouth, forming a holding basin known as a millpond. At the center of this embankment stood a timber sluice equipped with a hinged flap-gate. As the incoming flood tide rose, water pressure pushed the gate inward automatically, allowing seawater to fill the basin. The moment the tide reached its peak and began to ebb, the outward current swung the gate shut, trapping thousands of cubic metres of elevated seawater behind the dam.</p>
            <p><strong>C.</strong> Millers did not release the impounded water immediately. Instead, they waited roughly two to three hours until the sea level outside had fallen far enough to create a useful vertical drop, or "head." Once the difference reached at least one metre, the miller raised a secondary wooden paddle to channel a concentrated jet of water against an undershot wheel. Because the wheel turned only during the ebb phase, each tidal cycle yielded approximately four to five hours of grinding power—roughly ten hours of productive work in a twenty-four-hour day. Crucially, because the lunar day shifts forward by about fifty minutes every twenty-four hours, millers had to live beside their machinery and rise at irregular hours, sometimes milling by lantern light well past midnight.</p>
            <p><strong>D.</strong> Constructing and maintaining these coastal installations required substantial capital and specialized carpentry. Saltwater rapidly corroded iron fasteners and encouraged wood-boring marine molluscs, particularly the shipworm <em>Teredo navalis</em>, to tunnel through submerged beams. To counter biological decay, medieval monastic estates—who funded a disproportionate share of European tidal mills—sourced dense heartwood oak and periodically coated submerged sluice frames with heated pine tar. Even so, heavy winter storm surges could breach an earthen dam overnight, imposing repair bills far higher than those of inland stream mills.</p>
            <p><strong>E.</strong> Despite high upkeep, tidal mills remained commercially vital well into the eighteenth century, especially along the Atlantic seaboard of France, Britain, and colonial New England. In Brittany's Rance estuary alone, more than a dozen stone-built tidal mills supplied flour to naval ports and merchant ships. Their reliability proved decisive during periods of prolonged dry weather when inland river wheels stood motionless. Several late-eighteenth-century sites even adopted dual-basin layouts, connecting an upper and lower pond so that water could flow continuously across the wheel regardless of tidal phase, though the immense excavation costs prevented this design from becoming widespread.</p>
            <p><strong>F.</strong> The decisive decline of traditional tidal milling arrived not from mechanical failure, but from the expansion of steam-powered roller mills in the nineteenth century. Steam engines could be sited directly next to rail junctions and urban bakeries, freeing flour production from tidal timetables and coastal geography. By 1914, only a handful of wooden tidal wheels still turned in Europe. Yet over the past two decades, coastal engineers have revisited medieval millpond hydrodynamics. Modern tidal lagoon proposals replicate the exact ebb-generation logic pioneered by seventh-century carpenters—substituting low-head Kaplan turbines for oak paddles, while inheriting the same core engineering challenge: balancing predictable renewable output against sediment accumulation and estuary ecology.</p>
          `,
          questions: [
            {
              number: 1,
              kind: 'tfng',
              prompt:
                'River watermills were less vulnerable to seasonal weather disruption than tidal mills.',
              explanation:
                'Paragraph A states the opposite: river watermills frequently stalled during summer droughts or winter freezes, whereas tidal mills followed predictable lunar schedules.',
            },
            {
              number: 2,
              kind: 'tfng',
              prompt:
                'Timber evidence indicates that tidal grain mills were already operating in northern Ireland by the seventh century CE.',
              explanation:
                'Paragraph A explicitly notes archaeological timber surveys along the Thames estuary and northern Ireland confirming seventh-century CE tidal impoundments.',
            },
            {
              number: 3,
              kind: 'tfng',
              prompt:
                'Roman coastal engineers used iron-clad sluice gates in their earliest Mediterranean tidal mills.',
              explanation:
                'Paragraph A mentions fragmentary Roman stonework suggesting earlier experiments, but gives no information about iron-clad sluice gates.',
            },
            {
              number: 4,
              kind: 'tfng',
              prompt:
                'Because the lunar cycle shifts each day, tidal millers had to adjust their working hours regularly.',
              explanation:
                'Paragraph C explains that the lunar day shifts forward by about 50 minutes daily, forcing millers to work irregular hours, sometimes past midnight.',
            },
            {
              number: 5,
              kind: 'fill_blank',
              prompt:
                'Builders reinforced the earthen embankment across a coastal inlet with ___ to create a millpond. (NO MORE THAN TWO WORDS)',
              explanation:
                'Paragraph B: "erected a low earthen causeway reinforced with oak pilings across its mouth."',
            },
            {
              number: 6,
              kind: 'fill_blank',
              prompt:
                'Millers waited until the outside sea dropped enough to produce a vertical difference called a ___. (ONE WORD)',
              explanation:
                'Paragraph C: "fallen far enough to create a useful vertical drop, or \'head.\'"',
            },
            {
              number: 7,
              kind: 'fill_blank',
              prompt:
                'Each individual ebb cycle provided around ___ hours of grinding operation. (ONE WORD OR NUMBER RANGE)',
              explanation:
                'Paragraph C: "each tidal cycle yielded approximately four to five hours of grinding power."',
            },
            {
              number: 8,
              kind: 'fill_blank',
              prompt:
                'Medieval builders protected submerged sluice frames from decay by coating oak timber with heated ___. (NO MORE THAN TWO WORDS)',
              explanation:
                'Paragraph D: "periodically coated submerged sluice frames with heated pine tar."',
            },
            {
              number: 9,
              kind: 'mcq_single',
              prompt:
                'Why did dual-basin tidal mill layouts fail to become common in the eighteenth century?',
              options: [
                'A. They produced less flour than single-basin designs.',
                'B. Naval ports restricted stone construction along estuaries.',
                'C. Digging two connected basins was prohibitively expensive.',
                'D. They could only operate during winter storm surges.',
              ],
              explanation:
                'Paragraph E explains that "the immense excavation costs prevented this design from becoming widespread."',
            },
            {
              number: 10,
              kind: 'mcq_single',
              prompt:
                'According to Paragraph F, what was the primary cause of the decline of traditional tidal mills?',
              options: [
                'A. Damage caused by wood-boring marine molluscs.',
                'B. The rise of steam-powered mills located near railways and cities.',
                'C. Environmental regulations protecting estuary sediment.',
                'D. A shortage of skilled heartwood oak carpenters.',
              ],
              explanation:
                'Paragraph F attributes their decline to steam-powered roller mills positioned near rail junctions and urban bakeries.',
            },
            {
              number: 11,
              kind: 'mcq_single',
              prompt:
                'What do modern tidal lagoon proposals share with seventh-century tidal mills?',
              options: [
                'A. Both rely on oak paddles to regulate water flow.',
                'B. Both generate power primarily as impounded water exits on the ebb tide.',
                'C. Both eliminate sediment buildup inside river estuaries.',
                'D. Both require dual-basin reservoirs to run continuously.',
              ],
              explanation:
                'Paragraph F notes that modern proposals "replicate the exact ebb-generation logic pioneered by seventh-century carpenters."',
            },
            {
              number: 12,
              kind: 'mcq_multi',
              prompt:
                'Choose TWO factors from Paragraph D that increased maintenance difficulties for coastal tidal mills.',
              options: [
                'A. Corrosion of iron fasteners by saltwater',
                'B. Tunneling damage from marine molluscs',
                'C. Lack of access to nearby rail junctions',
                'D. Silting caused by summer river droughts',
                'E. High taxation imposed by monastic estates',
              ],
              maxSelections: 2,
              explanation:
                'Paragraph D highlights saltwater corrosion of iron fasteners (A) and tunneling by the marine mollusc Teredo navalis (B).',
            },
          ],
        },
      ],
      answers: {
        '1': 'FALSE',
        '2': 'TRUE',
        '3': 'NOT GIVEN',
        '4': 'TRUE',
        '5': 'oak pilings',
        '6': 'head',
        '7': 'four to five / 4 to 5 / 4-5',
        '8': 'pine tar',
        '9': 'C',
        '10': 'B',
        '11': 'B',
        '12': ['A', 'B'],
      },
    },
    { isDemo: true },
  );
}

export function createDemoListeningTest(): {
  test: OpenIeltsTest;
  mediaBlobs: Array<{ relativePath: string; mediaType: 'audio'; blob: Blob }>;
} {
  const test = adaptExamPayload(
    {
      id: DEMO_LISTENING_ID,
      skill: 'listening',
      title: 'Harbour Botanical Conservatory — Orientation & Audio Tour',
      subtitle: 'Built-in Listening Demo · Parts 1–2 · 10 Questions + Transcript',
      description:
        'An original 2-part Listening demo read aloud by your browser’s voice, with form completion, multiple-choice, matching, and full transcripts (open Practice Mode to test the Transcript).',
      durationMinutes: 15,
      sections: [
        {
          sectionNumber: 1,
          title: 'Part 1: Visitor Group Booking Enquiry',
          instructions:
            'Complete the booking notes below. Write ONE WORD AND/OR A NUMBER for each answer.',
          audioPath: 'media/part1-enquiry.wav',
          transcript: `RECEPTIONIST: Good morning, Harbour Botanical Conservatory, Visitor Bookings. How can I help you?\n\nCALLER: Hello, I'd like to reserve a guided morning visit for a local photography club next Thursday.\n\nRECEPTIONIST: Certainly. Let me open our group calendar. Could I take your surname first?\n\nCALLER: Yes, it's Caldwell — spelled C-A-L-D-W-E-L-L.\n\nRECEPTIONIST: Thank you, Ms Caldwell. And roughly how many members are coming?\n\nCALLER: We originally expected twenty, though two people had to cancel, so we'll be eighteen altogether.\n\nRECEPTIONIST: Eighteen is ideal — our discount band starts at fifteen visitors. Would you like the 9:30 a.m. slot or the 10:15 a.m. entry?\n\nCALLER: Let's take 10:15 so everyone has time to catch the harbour ferry.\n\nRECEPTIONIST: Great. Standard group admission is twelve pounds per person, which includes access to the Alpine Dome and the Orchid Wing. If your group wants to use tripods inside the glasshouses, we just ask for a refundable equipment pass — there's no extra charge, you simply collect it at the North Gate.\n\nCALLER: Perfect. Oh, one last question: is there somewhere we can leave heavy camera bags?\n\nRECEPTIONIST: Yes, there are free lockers right behind the Pavilion café.`,
          questions: [
            {
              number: 1,
              kind: 'fill_blank',
              prompt: 'Group contact surname: Ms ___ (ONE WORD)',
              explanation: 'The caller spells her surname: C-A-L-D-W-E-L-L.',
            },
            {
              number: 2,
              kind: 'fill_blank',
              prompt: 'Confirmed number of club visitors: ___ (A NUMBER)',
              explanation:
                'Initially twenty were expected, two cancelled, leaving 18 visitors.',
            },
            {
              number: 3,
              kind: 'fill_blank',
              prompt: 'Selected entry time slot: ___ a.m. (A TIME)',
              explanation: 'The caller chooses the 10:15 slot after the harbour ferry.',
            },
            {
              number: 4,
              kind: 'fill_blank',
              prompt: 'Collect the free tripod pass at the ___ Gate. (ONE WORD)',
              explanation:
                'The receptionist says the refundable equipment pass is collected at the North Gate.',
            },
            {
              number: 5,
              kind: 'fill_blank',
              prompt: 'Free luggage lockers are situated behind the ___ café. (ONE WORD)',
              explanation:
                'The receptionist notes free lockers are right behind the Pavilion café.',
            },
          ],
        },
        {
          sectionNumber: 2,
          title: 'Part 2: Glasshouse Architecture & Seasonal Exhibits',
          instructions:
            'Questions 6–10: Choose the correct letter(s) or match each zone to its primary climate feature.',
          audioPath: 'media/part2-tour.wav',
          transcript: `GUIDE: Welcome everyone to the Harbour Botanical Conservatory. Before we step into the glasshouses, let me briefly explain how our historic iron-and-glass structure regulates temperature without relying on heavy air conditioning.\n\nWhen the conservatory was restored in 2018, engineers replaced the cracked Victorian panes with double-glazed low-iron glass. Unlike tinted panels, this material lets maximum winter sunlight reach the tropical canopy while cutting heat loss overnight by nearly forty percent.\n\nAs you walk through the three main zones, notice the distinct environmental systems. First, the Cloud Forest Gallery uses high-pressure misting nozzles suspended near the roof trusses to keep humidity above eighty percent. Next door, the Arid Terrace relies on deep gravel beds to drain rainwater rapidly away from desert succulents. Finally, the Fern Ravine is sunken three metres below ground level so natural earth insulation keeps the air cool even in August.\n\nBefore we split up, two quick reminders for your safety: please stay on the stone walkways because the timber footbridges become slippery after misting, and keep your audio receiver switched to Channel 4 when entering the Orchid Wing.`,
          questions: [
            {
              number: 6,
              kind: 'mcq_single',
              prompt:
                'Why did restoration engineers install double-glazed low-iron glass in 2018?',
              options: [
                'A. To block bright winter sunlight from scorching leaves',
                'B. To maximize winter light while reducing overnight heat loss',
                'C. To make the Victorian roof lighter for automated vents',
                'D. To eliminate the need for misting inside the Cloud Forest',
              ],
              explanation:
                'The guide explains low-iron glass lets maximum winter sunlight in while cutting overnight heat loss by nearly 40%.',
            },
            {
              number: 7,
              kind: 'matching',
              prompt: 'Cloud Forest Gallery — primary environmental system:',
              options: [
                'A. Overhead misting nozzles maintaining high humidity',
                'B. Deep gravel beds for rapid rainwater drainage',
                'C. Below-ground earth insulation keeping air cool',
              ],
              explanation:
                'The Cloud Forest Gallery uses high-pressure misting nozzles suspended near the roof trusses.',
            },
            {
              number: 8,
              kind: 'matching',
              prompt: 'Arid Terrace — primary environmental system:',
              options: [
                'A. Overhead misting nozzles maintaining high humidity',
                'B. Deep gravel beds for rapid rainwater drainage',
                'C. Below-ground earth insulation keeping air cool',
              ],
              explanation:
                'The Arid Terrace relies on deep gravel beds to drain rainwater rapidly away from succulents.',
            },
            {
              number: 9,
              kind: 'matching',
              prompt: 'Fern Ravine — primary environmental system:',
              options: [
                'A. Overhead misting nozzles maintaining high humidity',
                'B. Deep gravel beds for rapid rainwater drainage',
                'C. Below-ground earth insulation keeping air cool',
              ],
              explanation:
                'The Fern Ravine is sunken three metres below ground for natural earth cooling.',
            },
            {
              number: 10,
              kind: 'mcq_multi',
              prompt: 'Choose TWO visitor instructions given by the guide at the end of the talk.',
              options: [
                'A. Remain on the stone walkways',
                'B. Avoid touching the desert gravel beds',
                'C. Tune audio receivers to Channel 4 in the Orchid Wing',
                'D. Leave umbrellas at the North Gate',
                'E. Photographers must turn off camera flash',
              ],
              maxSelections: 2,
              explanation:
                'The guide asks visitors to stay on the stone walkways (A) and keep receivers on Channel 4 inside the Orchid Wing (C).',
            },
          ],
        },
      ],
      answers: {
        '1': 'Caldwell',
        '2': '18 / eighteen',
        '3': '10:15 / 10.15',
        '4': 'North',
        '5': 'Pavilion',
        '6': 'B',
        '7': 'A',
        '8': 'B',
        '9': 'C',
        '10': ['A', 'C'],
      },
      mediaFiles: [
        {
          relativePath: 'media/part1-enquiry.wav',
          mediaType: 'audio',
          contentType: 'audio/wav',
        },
        {
          relativePath: 'media/part2-tour.wav',
          mediaType: 'audio',
          contentType: 'audio/wav',
        },
      ],
    },
    { isDemo: true },
  );

  return {
    test,
    mediaBlobs: [
      {
        relativePath: 'media/part1-enquiry.wav',
        mediaType: 'audio',
        blob: createDemoListeningWavBlob(16, 440),
      },
      {
        relativePath: 'media/part2-tour.wav',
        mediaType: 'audio',
        blob: createDemoListeningWavBlob(18, 523.25),
      },
    ],
  };
}

/**
 * Seed the built-in Reading and Listening demos into IndexedDB and remove
 * any stale non-Reading/Listening records from earlier sessions.
 */
export async function ensureDemoTestsSeeded(
  database: OpenIeltsDatabase = db,
): Promise<void> {
  // Prune any non-Reading / non-Listening records (e.g., old Writing/Speaking entries)
  const allTests = await database.tests.toArray();
  for (const t of allTests) {
    if ((t.skill as string) !== 'reading' && (t.skill as string) !== 'listening') {
      await deleteTestCascade(t.id, database);
    }
  }

  const existingReading = await database.tests.get(DEMO_READING_ID);
  if (!existingReading) {
    await saveTestWithMedia(createDemoReadingTest(), [], database);
  }

  const existingListening = await database.tests.get(DEMO_LISTENING_ID);
  if (!existingListening) {
    const { test, mediaBlobs } = createDemoListeningTest();
    await saveTestWithMedia(test, mediaBlobs, database);
  }
}
