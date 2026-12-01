import type {
  SpeakingCriterionKey,
  SpeakingCriterionScore,
  SpeakingEvaluationReport,
  SpeakingTopic,
  FluencyMetrics,
  SpeakingUpgradeDetailItem,
  DiagnosticQuestion,
  DiagnosticAssessmentResult,
  ProgressSessionPoint,
  MicroImprovementTask,
} from '../types/speakingTutor';
import type { EssaySegment, MainProblem, TutorIssue } from '../types/tutor';
import { roundIeltsBand, formatBand, listAvailableGeminiModels } from './tutorEngine';
import { playSpeech, stopSpeech } from './speech';
import { prepareStudioWavFromBlob } from './audioConditioner';

/* ------------------------------------------------------------------ */
/* Random Spontaneous Conversation Topics                              */
/* ------------------------------------------------------------------ */

export const RANDOM_SPEAKING_TOPICS: SpeakingTopic[] = [
  {
    id: 'rnd-daily-routine',
    part: 1,
    topic: 'Daily Routines & Time Management',
    category: 'Lifestyle',
    introAudioText:
      "Hello! Welcome to our IELTS Speaking session. I'll be your examiner today. Let's start with your daily routine. Could you describe what a typical morning looks like for you?",
    questions: [
      'Could you describe what a typical morning looks like for you?',
      'Do you prefer to wake up early or do you stay up late at night?',
      'How do you manage your time when you have a busy schedule?',
      'If you could change one thing about your daily routine, what would it be?'
    ],
    sampleBand8Answer:
      "On weekdays, my morning typically begins around six o'clock. The first thing I do is indulge in a brisk thirty-minute jog, which kickstarts my metabolism and clears my head. After a revitalizing shower, I prepare a nutritious breakfast while glancing through international news updates. I find that establishing this disciplined rhythm sets a productive, positive tone for the entire day ahead.",
    examinerTips: [
      'Use sequencing discourse markers: "To kick things off", "Subsequently", "In the aftermath of".',
      'Showcase high-level phrasal verbs & collocations: "kickstart my metabolism", "clears my head", "disciplined rhythm".',
      'Keep answers between 3 to 4 well-developed complex sentences.'
    ]
  },
  {
    id: 'rnd-technology-ai',
    part: 3,
    topic: 'Artificial Intelligence & Future of Work',
    category: 'Technology',
    introAudioText:
      "Good day! Today, let's explore technological disruption and artificial intelligence. In your opinion, how is AI reshaping modern careers?",
    questions: [
      'In your opinion, how is artificial intelligence reshaping modern career paths?',
      'Do you believe automated machines could completely replace human teachers in the future?',
      'What ethical concerns arise when organizations rely heavily on algorithms to make decisions?',
      'How can educational institutions adapt to prepare students for an AI-driven economy?'
    ],
    sampleBand8Answer:
      "From my perspective, artificial intelligence is serving as a catalyst for seismic changes across virtually every industrial sector. Rather than merely eliminating blue-collar jobs, it is increasingly automating repetitive cognitive tasks. Consequently, professionals must cultivate uniquely human competencies, such as critical reasoning, emotional intelligence, and interdisciplinary creativity, which machines cannot readily replicate.",
    examinerTips: [
      'Avoid simplistic adjectives like "good" or "bad"; employ "catalyst for seismic changes", "cognitive tasks".',
      'Demonstrate concession structures: "While automation streamlines productivity, it inevitably poses ethical dilemmas."',
      'Project an authoritative, analytical stance appropriate for Band 8+ in Part 3.'
    ]
  },
  {
    id: 'rnd-travel-culture',
    part: 1,
    topic: 'Travel & Cross-Cultural Experiences',
    category: 'Travel & Culture',
    introAudioText:
      "Welcome! Today, let's discuss travel and exploring unfamiliar cultures. Do you enjoy traveling to remote destinations or bustling metropolitan cities?",
    questions: [
      'Do you prefer traveling to remote destinations or bustling metropolitan cities?',
      'What was the most memorable trip you have ever taken, and why?',
      'How does traveling overseas broaden an individual\'s worldview?',
      'What are some common travel mishaps people experience, and how can they be avoided?'
    ],
    sampleBand8Answer:
      "Without hesitation, I am drawn to secluded, off-the-beaten-track destinations rather than hyper-commercialized tourist hubs. A few years ago, I trekked through the Knuckles Mountain Range in central Sri Lanka. Being immersed in pristine biodiversity and interacting with humble agrarian communities was profoundly humbling. It truly opened my eyes to alternative ways of living in harmony with nature.",
    examinerTips: [
      'Use evocative sensory phrases: "off-the-beaten-track", "pristine biodiversity", "profoundly humbling".',
      'Use past continuous and past perfect structures for storytelling: "While I was trekking...", "I had never witnessed...".',
      'Maintain natural intonation and cadence without memorized monotone phrasing.'
    ]
  },
  {
    id: 'rnd-food-culinary',
    part: 1,
    topic: 'Food, Gastronomy & Dining Traditions',
    category: 'Food & Nutrition',
    introAudioText:
      "Hello! It's a pleasure to speak with you today. Let's talk about food and dining. Do you prefer home-cooked meals or dining out in restaurants?",
    questions: [
      'Do you prefer savoring home-cooked meals or dining out at gourmet restaurants?',
      'What is a traditional dish from your culture that you take pride in preparing?',
      'How have dining habits among young people changed in recent decades?',
      'Do you consider cooking to be an essential life skill that schools should teach?'
    ],
    sampleBand8Answer:
      "While dining out undoubtedly offers convenience and culinary novelty, I have a deep penchant for wholesome home-cooked meals. Preparing dishes from scratch allows me to meticulously monitor nutritional balance and experiment with aromatic spices like turmeric, cardamom, and roasted chili. There is also an undeniable sense of accomplishment in sharing a freshly cooked meal with loved ones.",
    examinerTips: [
      'Incorporate sensory culinary vocabulary: "aromatic spices", "nutritional balance", "culinary novelty".',
      'Deploy balance markers: "While X undoubtedly offers..., I have a strong preference for Y".',
      'Vary stress and rhythm to emphasize adjectives like "wholesome", "undeniable", "meticulously".'
    ]
  },
  {
    id: 'rnd-environment-sustainability',
    part: 3,
    topic: 'Environmental Preservation & Sustainability',
    category: 'Environment',
    introAudioText:
      "Good day! Today let's tackle one of the most pressing global challenges: environmental preservation. Who bears greater responsibility for combating climate change—individuals or national governments?",
    questions: [
      'Who bears greater responsibility for combating climate change—individual citizens or national governments?',
      'How effective are single-use plastic bans in reducing marine pollution?',
      'Do you think environmental education in primary schools can foster genuine long-term eco-consciousness?',
      'What renewable energy source holds the greatest promise for sustainable development?'
    ],
    sampleBand8Answer:
      "In my estimation, while individual conscientiousness regarding recycling and energy conservation is commendable, the lion's share of responsibility rests squarely on national governments and multinational corporations. Systemic decarbonization requires aggressive legislative policies, heavy subsidies for renewable energy infrastructure, and strict carbon taxation. Individual choices alone cannot counteract unchecked industrial emissions.",
    examinerTips: [
      'Use idiomatic academic phrases: "the lion\'s share of responsibility", "rests squarely on", "unchecked industrial emissions".',
      'Support opinions with macroeconomic reasoning: "subsidies for renewable infrastructure", "carbon taxation".',
      'Use smooth pauses for emphasis before key arguments.'
    ]
  },
  {
    id: 'rnd-cuecard-achievement',
    part: 2,
    topic: 'Describe a significant personal goal you successfully achieved',
    category: 'Personal Development',
    introAudioText:
      "Now we move to Part 2. I am going to give you a topic card. You will have one minute to prepare your notes, and then you should speak for one to two minutes.",
    questions: [
      'You have 1 minute to prepare notes, then speak for 1 to 2 minutes.'
    ],
    cueCardPoints: [
      'What the goal was and when you set it',
      'What obstacles or setbacks you encountered along the way',
      'How you overcame these difficulties',
      'And explain why achieving this milestone felt so rewarding.'
    ],
    sampleBand8Answer:
      "I would like to recount the arduous journey of completing a half-marathon last November. Having led a predominantly sedentary lifestyle during the lockdown, my cardiovascular stamina had deteriorated significantly. Setting this ambitious target was essentially a commitment to reclaiming my physical vitality.\n\nThe preparation process was far from plain sailing. Around mid-way through my twelve-week training regimen, I suffered excruciating shin splints that threatened to derail my aspirations altogether. Instead of throwing in the towel, I sought professional physiotherapy, restructured my footwear, and embraced low-impact cross-training like swimming to maintain endurance.\n\nCrossing that finish line was an indescribably euphoric sensation. It wasn't merely about the finisher's medal; it was definitive proof that steadfast discipline and resilience can overcome debilitating self-doubt.",
    examinerTips: [
      'Structure your 2 minutes chronologically: Initial motivation → The hurdle → The turning point → Psychological reflection.',
      'Incorporate vivid idioms naturally: "far from plain sailing", "throwing in the towel", "crossing the finish line".',
      'Vary pitch to emphasize the emotional turning point.'
    ]
  },
  {
    id: 'rnd-music-creative',
    part: 1,
    topic: 'Music, Soundtracks & Mood Regulation',
    category: 'Arts & Culture',
    introAudioText:
      "Hello! Let's talk about music and creative expression. What genre of music do you typically listen to when you want to unwind?",
    questions: [
      'What genre of music do you typically listen to when you want to unwind?',
      'Do you prefer attending live music concerts or listening through headphones in solitude?',
      'Did you learn to play any musical instruments during your childhood?',
      'Do you believe music education should be compulsory in all schools?'
    ],
    sampleBand8Answer:
      "Whenever I need to decompress after an exhausting day, I naturally gravitate toward acoustic folk or instrumental ambient melodies. There is something profoundly therapeutic about intricate acoustic guitar fingerpicking paired with gentle harmonies. It serves as an acoustic sanctuary, effectively filtering out urban noise and restoring my mental equilibrium.",
    examinerTips: [
      'Use evocative sensory metaphors: "acoustic sanctuary", "restoring mental equilibrium", "profoundly therapeutic".',
      'Use natural spoken connectors: "Whenever I need to...", "There is something inherently...".'
    ]
  },
  {
    id: 'rnd-sports-fitness',
    part: 1,
    topic: 'Sports, Athletics & Well-being',
    category: 'Health & Fitness',
    introAudioText:
      "Welcome! Today, let's discuss sports, outdoor recreation, and physical fitness. What physical activities do you engage in to stay active?",
    questions: [
      'What physical activities do you engage in on a regular basis to maintain fitness?',
      'Did you participate in team sports when you were attending school?',
      'Why do you think extreme sports like skydiving or rock climbing have gained immense popularity?',
      'Should professional athletes receive exceptionally high salaries compared to medical doctors?'
    ],
    sampleBand8Answer:
      "To keep myself in decent physical shape, I try to balance moderate calisthenics with high-intensity interval training three to four mornings a week. Growing up, I was an avid cricket player, which taught me the invaluable virtues of teamwork, tactical anticipation, and grace under pressure. Engaging in regular physical exertion not only elevates my energy levels but also drastically mitigates work-related stress.",
    examinerTips: [
      'Incorporate fitness terminology: "moderate calisthenics", "high-intensity interval training", "mitigates stress".',
      'Collocate naturally: "invaluable virtues", "grace under pressure", "tactical anticipation".'
    ]
  }
];

/* ------------------------------------------------------------------ */
/* Spoken Band 8 Upgrades & Idioms Knowledge Base                     */
/* ------------------------------------------------------------------ */

export const SPOKEN_BAND8_UPGRADES: Record<string, {
  upgraded: string;
  criterion: SpeakingCriterionKey;
  critique: string;
  critiqueSi?: string;
  value: string;
  valueSi?: string;
}> = {
  // Spoken Discourse Markers (FC & LR)
  'i think': {
    upgraded: 'from my vantage point,',
    criterion: 'FC',
    critique: '"I think" is repeated constantly by Band 5–6 candidates. Examiners look for varied discourse markers.',
    critiqueSi: '"I think" නිතර කීම සරල කථන රටාවකි. ඒ වෙනුවට "from my vantage point" යොදන්න.',
    value: 'Injects sophisticated discourse opener (+FC Band 8), establishing candidate fluency and viewpoint.',
    valueSi: 'කථන චතුරතාව සහ පැහැදිලි ආස්ථානයක් පෙන්වයි.'
  },
  'i believe': {
    upgraded: 'I am firmly convinced that',
    criterion: 'FC',
    critique: 'Standard conversational phrase that can be upgraded with modal conviction.',
    critiqueSi: 'සාමාන්‍ය විශ්වාසය පළ කිරීම වෙනුවට ස්ථිර ස්ථාවරයක් පෙන්වන යෙදුමකි.',
    value: 'Demonstrates persuasive speaking register (+FC & LR).',
    valueSi: 'ස්ථිර අදහස් දැක්වීමක් සඳහා කථන ලකුණු නංවයි.'
  },
  'in my opinion': {
    upgraded: 'in my humble estimation,',
    criterion: 'FC',
    critique: '"In my opinion" is an overused cliché in IELTS speaking.',
    critiqueSi: '"In my opinion" යනු බහුලව භාවිත වන සරල යෙදුමකි.',
    value: 'Demonstrates conversational modesty and stylistic flair (+FC).',
    valueSi: 'වඩාත් පරිණත කථන ආරම්භයක් ලබා දෙයි.'
  },
  'because': {
    upgraded: 'chiefly owing to the fact that',
    criterion: 'GRA',
    critique: 'Frequent short "because" conjunctions produce choppy, staccato sentence structures.',
    critiqueSi: '"because" නිතර යෙදීමෙන් වාක්‍ය කෙටි හා සරල වේ.',
    value: 'Constructs an extended subordinate causal clause (+GRA Band 8).',
    valueSi: 'සංකීර්ණ හේතු වාක්‍ය ඛණ්ඩයක් ගොඩනගයි.'
  },
  'and also': {
    upgraded: 'furthermore, it is worth highlighting that',
    criterion: 'FC',
    critique: '"and also" is an informal spoken linking habit.',
    critiqueSi: '"and also" යනු සරල කතාබහේදී යොදන සන්ධි පදයකි.',
    value: 'Smoothly connects secondary points with cohesive academic weight (+FC).',
    valueSi: 'කථනය අතර සුමට සබඳතාවක් තහවුරු කරයි.'
  },
  'but': {
    upgraded: 'having said that, however,',
    criterion: 'FC',
    critique: 'Repeated simple "but" breaks the rhythmic flow of spoken discourse.',
    critiqueSi: '"but" නිතර යෙදීම කථන රටාවේ රිද්මය බිඳ දමයි.',
    value: 'Introduces a nuanced contrastive concession marker (+FC).',
    valueSi: 'විරුද්ධ අදහස් ඉදිරිපත් කිරීමේදී ඉහළ ලකුණු ලබා දෙන සංක්‍රාන්ති යෙදුමකි.'
  },

  // Vocabulary & Spoken Idiomatic Collocations (LR)
  'very good': {
    upgraded: 'thoroughly rewarding',
    criterion: 'LR',
    critique: '"very good" is an elementary intensifier combination below Band 7.',
    critiqueSi: '"very good" යනු සරල ඉංග්‍රීසි යෙදුමකි.',
    value: 'Upgrades to idiomatic affective adjective (+LR Band 8).',
    valueSi: 'ශ්‍රාවකයා ආකර්ෂණය කරගන්නා උසස් නාමවිශේෂණයක් භාවිත කරයි.'
  },
  'good': {
    upgraded: 'exceptionally beneficial',
    criterion: 'LR',
    critique: 'Generic adjective that demonstrates zero lexical range.',
    critiqueSi: 'වඩාත් නිශ්චිත අර්ථයක් නොදෙන සරල වචනයකි.',
    value: 'Specifies positive utility with Band 8 academic collocation (+LR).',
    valueSi: 'LR ලකුණු ඉහළ නංවන ප්‍රබල වචනයකි.'
  },
  'a lot of': {
    upgraded: 'an extensive array of',
    criterion: 'LR',
    critique: '"a lot of" is overused spoken vernacular.',
    critiqueSi: '"a lot of" යනු සරල කතාබහේදී නිතර කියවෙන යෙදුමකි.',
    value: 'Replaces colloquial quantifier with sophisticated lexical chunk (+LR).',
    valueSi: 'බහුවිධභාවය ප්‍රකාශ කිරීමට උසස් යෙදුමකි.'
  },
  'many': {
    upgraded: 'a plethora of',
    criterion: 'LR',
    critique: 'Basic quantifier that limits lexical scoring.',
    critiqueSi: 'සරල ප්‍රමාණ පදයකි.',
    value: 'Showcases rich idiomatic vocabulary (+LR Band 8.5).',
    valueSi: 'කථන පරාසය පුළුල් කරන ඉහළ ලකුණු හිමිවන යෙදුමකි.'
  },
  'like to': {
    upgraded: 'have an immense penchant for',
    criterion: 'LR',
    critique: '"I like to" is kindergarten-level phrasing in IELTS Speaking.',
    critiqueSi: '"I like to" යනු ප්‍රාථමික මට්ටමේ යෙදුමකි.',
    value: 'Demonstrates native-like mastery of inclination verbs (+LR).',
    valueSi: 'කැමැත්ත ප්‍රකාශ කිරීමේදී උසස් විලාසයක් පෙන්වයි.'
  },
  'bad': {
    upgraded: 'decidedly detrimental',
    criterion: 'LR',
    critique: 'Vague, low-level evaluation word.',
    critiqueSi: 'අවම ලකුණු මට්ටමේ සරල වචනයකි.',
    value: 'Injects targeted academic evaluation (+LR Band 8).',
    valueSi: 'අහිතකර බලපෑම විධිමත් ලෙස විස්තර කරයි.'
  },
  'big problem': {
    upgraded: 'pressing conundrum',
    criterion: 'LR',
    critique: '"big problem" lacks nuance and descriptive depth.',
    critiqueSi: '"big problem" යනු නොගැඹුරු සරල යෙදුමකි.',
    value: 'Upgrades to idiomatic noun phrase (+LR).',
    valueSi: 'ගැටලුවේ බරපතලකම මනාව ප්‍රකාශ කරයි.'
  },
  'hard': {
    upgraded: 'exceedingly demanding',
    criterion: 'LR',
    critique: '"hard" is overly plain and colloquial.',
    critiqueSi: 'සරල කතාබස් වචනයකි.',
    value: 'Showcases advanced modifier + adjective pairing (+LR).',
    valueSi: 'දුෂ්කරතාව විස්තර කිරීමේදී LR ලකුණු නංවයි.'
  },
  'every day': {
    upgraded: 'on a day-to-day basis',
    criterion: 'LR',
    critique: 'Direct repetition of basic temporal phrase.',
    critiqueSi: 'නිතර භාවිත වන සරල කාල ප්‍රකාශනයකි.',
    value: 'Transforms phrase into a fluid idiomatic adverbial (+LR & FC).',
    valueSi: 'දෛනික ක්‍රියාවලිය චතුර ලෙස ඉදිරිපත් කරයි.'
  },
  'in my country': {
    upgraded: 'across my native land,',
    criterion: 'LR',
    critique: 'Predictable and repetitive phrase used by almost all international candidates.',
    critiqueSi: 'සියලුම සිසුන් නිතරම කියන පුරුදු යෙදුමකි.',
    value: 'Provides elegant, authentic geographic contextualization (+LR).',
    valueSi: 'මව්බිම පිළිබඳ අභිමානය සහ චතුර බව පෙන්වයි.'
  },
  'relax': {
    upgraded: 'decompress and recharge',
    criterion: 'LR',
    critique: 'Monosyllabic common verb without sensory or mental imagery.',
    critiqueSi: 'සරල ක්‍රියාපදයකි.',
    value: 'Uses dual-action collocation reflecting modern idiomatic speech (+LR).',
    valueSi: 'විවේකය සහ මානසික සුවය විචිත්‍රවත් ලෙස විස්තර කරයි.'
  },
  'really': {
    upgraded: 'profoundly',
    criterion: 'LR',
    critique: '"really" is an informal conversational crutch.',
    critiqueSi: '"really" යනු පුරුද්දට කියවෙන සරල වචනයකි.',
    value: 'Upgrades to expressive Band 8 emotional adverb (+LR).',
    valueSi: 'අවධාරණය උසස් මට්ටමකින් සිදු කරයි.'
  },
  'very interesting': {
    upgraded: 'utterly captivating',
    criterion: 'LR',
    critique: 'Standard weak adjective pairing.',
    critiqueSi: 'දුර්වල නාමවිශේෂණ එකතුවකි.',
    value: 'Replaces weak modifier with non-gradable dramatic adjective (+LR).',
    valueSi: 'උද්යෝගය මනාව ප්‍රකාශ කරන ආකර්ෂණීය යෙදුමකි.'
  },
  'i want to': {
    upgraded: 'I genuinely aspire to',
    criterion: 'GRA',
    critique: '"want to" reflects simple present intention without ambition.',
    critiqueSi: '"want to" යනු ඉතා සරල අභිලාෂයකි.',
    value: 'Demonstrates higher register modal verb with intentional depth (+GRA & LR).',
    valueSi: 'අනාගත බලාපොරොත්තුව ශාස්ත්‍රීය ලෙස ඉදිරිපත් කරයි.'
  },
  'i like': {
    upgraded: 'I have a profound fondness for',
    criterion: 'LR',
    critique: 'Repetitive elementary preference verb.',
    critiqueSi: 'නිතර කියවෙන මූලික ක්‍රියාපදයකි.',
    value: 'Demonstrates rich emotional noun collocation (+LR Band 8).',
    valueSi: 'කැමැත්ත ප්‍රකාශ කිරීමේ උසස් වාග්කෝෂයකි.'
  },
  'a lot': {
    upgraded: 'substantially',
    criterion: 'LR',
    critique: 'Slangy colloquial degree adverb.',
    critiqueSi: 'සරල කතාබස් වචනයකි.',
    value: 'Elevates degree modification to formal spoken register (+LR).',
    valueSi: 'ප්‍රමාණය විධිමත් ලෙස දක්වයි.'
  },
  'important': {
    upgraded: 'of paramount significance',
    criterion: 'LR',
    critique: 'Generic descriptor that misses an opportunity for a prepositional phrase.',
    critiqueSi: 'නිතර යෙදෙන සරල වචනයකි.',
    value: 'Converts simple adjective into prestige prepositional phrase (+LR & GRA).',
    valueSi: 'වැදගත්කම ඉහළින්ම අවධාරණය කරයි.'
  },
  'help': {
    upgraded: 'facilitate and foster',
    criterion: 'LR',
    critique: 'Basic action verb with limited range.',
    critiqueSi: 'සරල ක්‍රියාපදයකි.',
    value: 'Combines dual enabling verbs for Band 8 Lexical Resource.',
    valueSi: 'උපකාරය සහ වර්ධනය එකවර ප්‍රකාශ කරයි.'
  },
  'people': {
    upgraded: 'individuals from all walks of life',
    criterion: 'LR',
    critique: 'Over-generalized bare noun.',
    critiqueSi: 'සාමාන්‍ය නාම පදයකි.',
    value: 'Expands into inclusive idiomatic demographic phrase (+LR & FC).',
    valueSi: 'සමාජයේ සෑම තරාතිරමකම ජනතාව ආවරණය කරන උසස් යෙදුමකි.'
  },
  'learn': {
    upgraded: 'acquire invaluable insights into',
    criterion: 'LR',
    critique: 'Flat cognitive verb.',
    critiqueSi: 'සරල ඉගෙනුම් ක්‍රියාපදයකි.',
    value: 'Demonstrates academic collocation for intellectual acquisition (+LR).',
    valueSi: 'දැනුම ලබා ගැනීම ගැඹුරින් විස්තර කරයි.'
  },
  'free time': {
    upgraded: 'cherished leisure hours',
    criterion: 'LR',
    critique: 'Basic compound noun.',
    critiqueSi: 'සාමාන්‍ය නිදහස් වේලාව යන්නයි.',
    value: 'Adds evocative descriptive adjective and professional noun (+LR).',
    valueSi: 'විවේක කාලයේ වටිනාකම මනාව දක්වයි.'
  },
  'make me happy': {
    upgraded: 'bring me immense contentment',
    criterion: 'LR',
    critique: 'Juvenile verbal phrase.',
    critiqueSi: 'ළදරු මට්ටමේ ප්‍රකාශනයකි.',
    value: 'Upgrades to idiomatic abstract noun structure (+LR).',
    valueSi: 'මානසික සතුට පරිණත ලෙස විස්තර කරයි.'
  },

  // Pronunciation & Rhythmic Phrasing (PR)
  'you know': {
    upgraded: 'as you may well appreciate,',
    criterion: 'PR',
    critique: '"you know" is an unhelpful filler that degrades candidate pronunciation rhythm and coherence.',
    critiqueSi: '"you know" යනු කථනයේ රිද්මය බිඳින අනවශ්‍ය පිරවුම් වචනයකි.',
    value: 'Transforms unconscious verbal tic into an articulate rapport marker (+PR & FC).',
    valueSi: 'කථන රිද්මය සහ ශ්‍රාවක සබඳතාව ආරක්ෂා කරයි.'
  },
  'like': {
    upgraded: 'such as, for instance,',
    criterion: 'FC',
    critique: 'Casual youth filler "like" undermines examiner perception of academic seriousness.',
    critiqueSi: '"like" නිතර පිරවුමක් ලෙස කීම ලකුණු අඩු වීමට හේතු වේ.',
    value: 'Replaces verbal crutch with crisp, clear exemplification (+FC).',
    valueSi: 'පැහැදිලි උදාහරණ දැක්වීමක් බවට පත් කරයි.'
  }
};

/* ------------------------------------------------------------------ */
/* Spoken Spoken Slip Rules (Stage 2 Marker)                          */
/* ------------------------------------------------------------------ */

interface SpokenRule {
  id: string;
  regex: RegExp;
  replacement: string | ((m: string, ...groups: string[]) => string);
  title: string;
  category: TutorIssue['category'];
  severity: TutorIssue['severity'];
  why: string;
  whySi: string;
  rule: string;
  tag?: string;
}

const SPOKEN_GRAMMAR_RULES: SpokenRule[] = [
  {
    id: 'spk-people-is',
    regex: /\b(people)\s+is\b/gi,
    replacement: '$1 are',
    title: 'Subject-Verb Agreement: "People is"',
    category: 'Grammar',
    severity: 'High',
    why: 'In spoken English, "people" is a plural collective noun and must agree with "are" or "were". Saying "people is" immediately drops Grammatical Range & Accuracy to Band 5.',
    whySi: '"People" යනු බහුවචන නාම පදයක් බැවින් "are" හෝ "were" යෙදිය යුතුය. "people is" කීමෙන් GRA ලකුණු පහත වැටේ.',
    rule: 'People + are / were (plural verb agreement).',
    tag: 'Band 5 Pitfall'
  },
  {
    id: 'spk-i-am-agree',
    regex: /\b(I)\s+am\s+agree\b/gi,
    replacement: '$1 agree',
    title: 'Active Verb Confusion: "I am agree"',
    category: 'Grammar',
    severity: 'High',
    why: '"Agree" is an action verb in English, not an adjective. Say "I agree" or "I completely agree", never "I am agree".',
    whySi: '"Agree" ක්‍රියාපදයක් බැවින් "I am agree" නොකියා "I agree" යයි කියන්න.',
    rule: 'Subject + agree (NOT: subject + am + agree).',
    tag: 'Spoken Habit'
  },
  {
    id: 'spk-more-better',
    regex: /\bmore\s+(better|faster|cheaper|easier|higher|closer)\b/gi,
    replacement: (m, adj) => adj,
    title: 'Double Comparative Error',
    category: 'Grammar',
    severity: 'High',
    why: 'English adjectives ending in -er (better, faster, cheaper) are already comparative. Adding "more" before them is a double comparative error.',
    whySi: '-er අගට ඇති නාමවිශේෂණ සමඟ "more" යෙදීම ව්‍යාකරණමය දෝෂයකි.',
    rule: 'Use either "more + adjective" OR "adjective-er", never both.',
    tag: 'Double Comparative'
  },
  {
    id: 'spk-peoples',
    regex: /\bpeoples\b/gi,
    replacement: 'people',
    title: 'Plural Form Error: "Peoples"',
    category: 'Grammar',
    severity: 'Medium',
    why: '"People" is already the plural of person. "Peoples" only refers to distinct ethnic tribes, not ordinary individuals.',
    whySi: '"Person" හි සාමාන්‍ය බහුවචනය "people" වේ.',
    rule: 'One person → multiple people.',
    tag: 'Plural Trap'
  },
  {
    id: 'spk-informations',
    regex: /\b(an\s+)?informations\b/gi,
    replacement: 'information',
    title: 'Uncountable Noun: "Informations"',
    category: 'Vocabulary',
    severity: 'High',
    why: '"Information" is strictly uncountable in standard English. You cannot add -s or say "an information". Use "information" or "a piece of information".',
    whySi: '"Information" ගිණිය නොහැකි නාම පදයක් බැවින් -s එකතු නොකරන්න.',
    rule: 'Uncountable: information / pieces of information.',
    tag: 'Uncountable Noun'
  },
  {
    id: 'spk-filler-um-uh',
    regex: /\b(um+|uh+|erm+)\b/gi,
    replacement: '',
    title: 'Verbal Hesitation Filler',
    category: 'Structure',
    severity: 'Medium',
    why: 'Excessive reliance on vocalized pauses like "um" or "uh" signals processing delays to the examiner, pulling Fluency & Coherence down.',
    whySi: '"um" හෝ "uh" නිතර කීමෙන් කථන චතුරතාව (Fluency) අඩුවේ. ඒ වෙනුවට නිහඬ විරාමයක් හෝ "Well, to be fair" වැනි සන්ධියක් යොදන්න.',
    rule: 'Pause silently for 1 second or use a discourse marker instead of "um".',
    tag: 'Fluency Killer'
  },
  {
    id: 'spk-he-she-dont',
    regex: /\b(he|she|it)\s+don'?t\b/gi,
    replacement: '$1 doesn\'t',
    title: 'Subject-Verb Agreement: "He/She don\'t"',
    category: 'Grammar',
    severity: 'High',
    why: 'Third person singular subjects (he, she, it) require the auxiliary "doesn\'t", not "don\'t".',
    whySi: 'තෙවන පාර්ශ්ව ඒකවචන සඳහා "doesn\'t" යෙදිය යුතුය.',
    rule: 'He / She / It + does not (doesn\'t).',
    tag: 'Fundamental SVA'
  },
  {
    id: 'spk-listen-music',
    regex: /\blisten\s+music\b/gi,
    replacement: 'listen to music',
    title: 'Missing Dependent Preposition: "listen music"',
    category: 'Grammar',
    severity: 'Medium',
    why: 'The verb "listen" requires the preposition "to" before an object: "listen to music", "listen to the radio".',
    whySi: '"listen" ක්‍රියාපදයෙන් පසුව "to" නිපාතය යෙදිය යුතුය: "listen to music".',
    rule: 'listen + to + noun.',
    tag: 'Preposition Slip'
  },
  {
    id: 'spk-depend-of',
    regex: /\bdepends?\s+of\b/gi,
    replacement: 'depends on',
    title: 'Incorrect Preposition: "depend of"',
    category: 'Grammar',
    severity: 'Medium',
    why: 'In English, the verb "depend" collocates with "on" or "upon", never "of".',
    whySi: '"depend" සමඟ යෙදෙන්නේ "on" නිපාතයයි: "it depends on...".',
    rule: 'depend + on / upon (NOT: depend of).',
    tag: 'Preposition Collocation'
  },
  {
    id: 'spk-do-mistake',
    regex: /\b(make|do)\s+a\s+mistake\b/gi,
    replacement: 'make a mistake',
    title: 'Collocation Error: "do a mistake"',
    category: 'Vocabulary',
    severity: 'Medium',
    why: 'In English, we say "make a mistake", never "do a mistake". "Do" does not collocate with errors.',
    whySi: 'ඉංග්‍රීසි භාෂාවේදී "do a mistake" නොකියා "make a mistake" යයි කියනු ලැබේ.',
    rule: 'make a mistake / made a mistake (verb collocation).',
    tag: 'Make vs Do'
  }
];

/* ------------------------------------------------------------------ */
/* Fluency & Speech Analysis Helpers                                  */
/* ------------------------------------------------------------------ */

export function analyzeCandidateSpeechFluency(text: string, durationSec: number = 30): FluencyMetrics {
  const words = text.trim().split(/\s+/).filter(Boolean);
  const wordCount = words.length;
  // If duration is 0 or unrecorded (e.g. typed input), estimate natural conversational duration based on ~130 WPM
  const effectiveSec = durationSec > 0
    ? Math.max(durationSec, 5)
    : Math.max(15, Math.round(wordCount / 2.2));
  const wordsPerMinute = effectiveSec > 0 ? Math.round((wordCount / effectiveSec) * 60) : 130;

  const hesitationMatches = text.match(/\b(um+|uh+|erm+|like|you know|sort of|kind of)\b/gi) || [];
  const fillerCount = hesitationMatches.length;
  const fillerRatio = wordCount > 0 ? Number((fillerCount / wordCount).toFixed(2)) : 0;

  return {
    wordCount,
    durationSec: effectiveSec,
    wordsPerMinute,
    fillerCount,
    fillerRatio,
    hesitationWords: Array.from(new Set(hesitationMatches.map(w => w.toLowerCase())))
  };
}

/* ------------------------------------------------------------------ */
/* Spoken Upgrade Segments Generator (Stage 3 Sandbox)                */
/* ------------------------------------------------------------------ */

export function generateSpokenUpgradeSegments(spokenText: string): EssaySegment[] {
  if (!spokenText.trim()) return [];

  const segments: EssaySegment[] = [];
  const lower = spokenText.toLowerCase();
  let cursor = 0;

  // Build sorted keys by length descending to match multi-word phrases first
  const upgradeKeys = Object.keys(SPOKEN_BAND8_UPGRADES).sort((a, b) => b.length - a.length);

  while (cursor < spokenText.length) {
    let matched = false;

    for (const key of upgradeKeys) {
      const targetSub = lower.slice(cursor, cursor + key.length);
      if (targetSub === key) {
        // Boundary check: word boundaries
        const prevChar = cursor > 0 ? lower[cursor - 1] : ' ';
        const nextChar = cursor + key.length < lower.length ? lower[cursor + key.length] : ' ';
        const isPrevBoundary = /[\s,.;:!?\-"]/.test(prevChar);
        const isNextBoundary = /[\s,.;:!?\-"]/.test(nextChar);

        if (isPrevBoundary && isNextBoundary) {
          const originalSnippet = spokenText.slice(cursor, cursor + key.length);
          const upgradeInfo = SPOKEN_BAND8_UPGRADES[key];

          // Preserve initial capitalization if present
          let replacement = upgradeInfo.upgraded;
          if (originalSnippet[0] === originalSnippet[0].toUpperCase() && originalSnippet[0] !== originalSnippet[0].toLowerCase()) {
            replacement = replacement.charAt(0).toUpperCase() + replacement.slice(1);
          }

          segments.push({
            type: 'replace',
            text: originalSnippet,
            to: replacement,
            note: upgradeInfo.value
          });

          cursor += key.length;
          matched = true;
          break;
        }
      }
    }

    if (!matched) {
      // Accumulate standard unchanged text
      const nextWordMatch = spokenText.slice(cursor).search(/\b/);
      const step = nextWordMatch > 0 ? nextWordMatch : 1;
      const unch = spokenText.slice(cursor, cursor + step);

      if (segments.length > 0 && segments[segments.length - 1].type === 'text') {
        segments[segments.length - 1].text += unch;
      } else {
        segments.push({ type: 'text', text: unch });
      }
      cursor += step;
    }
  }

  // If no upgrade was matched at all, generate at least 2 conversational enrichments
  const hasReplaces = segments.some(s => s.type === 'replace');
  if (!hasReplaces && spokenText.trim().length > 15) {
    // Inject introductory Band 8 discourse marker
    const firstWordMatch = spokenText.match(/^(\s*)([A-Za-z]+)(\b.*)$/s);
    if (firstWordMatch) {
      return [
        {
          type: 'replace',
          text: firstWordMatch[2],
          to: `Well, from my perspective, ${firstWordMatch[2].toLowerCase()}`,
          note: 'Adds natural native conversational discourse marker for Fluency Band 8'
        },
        {
          type: 'text',
          text: firstWordMatch[3]
        }
      ];
    }
  }

  return segments;
}

/* ------------------------------------------------------------------ */
/* Offline Local Speaking Evaluator Engine                            */
/* ------------------------------------------------------------------ */

export function evaluateSpokenTurnLocally(
  question: string,
  spokenText: string,
  topicContext?: SpeakingTopic,
  audioDurationSec: number = 25
): SpeakingEvaluationReport {
  const cleanSpoken = spokenText.trim();
  const fluency = analyzeCandidateSpeechFluency(cleanSpoken, audioDurationSec);
  const words = cleanSpoken.split(/\s+/).filter(Boolean);
  const wordCount = words.length;

  // 1. Stage 2 Correction Pass: Scan for grammar slips & fillers with exact positions
  type IssueWithPos = TutorIssue & { startIndex: number };
  const rawIssues: IssueWithPos[] = [];

  for (const rule of SPOKEN_GRAMMAR_RULES) {
    rule.regex.lastIndex = 0;
    const matches = Array.from(cleanSpoken.matchAll(rule.regex));
    if (matches.length > 0) {
      for (const m of matches) {
        const originalSnippet = m[0];
        rule.regex.lastIndex = 0;
        const correctedSnippet = typeof rule.replacement === 'function' 
          ? rule.replacement(m[0], ...(m.slice(1)))
          : m[0].replace(rule.regex, rule.replacement);

        rawIssues.push({
          id: `${rule.id}-${rawIssues.length}`,
          title: rule.title,
          category: rule.category,
          severity: rule.severity,
          original: originalSnippet,
          corrected: correctedSnippet || '(remove filler)',
          why: rule.why,
          whySi: rule.whySi,
          rule: rule.rule,
          lessonTopic: 'sentence-structure',
          occurrences: 1,
          tag: rule.tag,
          startIndex: typeof m.index === 'number' ? m.index : 0
        });
      }
    }
  }

  // Sort issues strictly by their starting index in the speech
  rawIssues.sort((a, b) => a.startIndex - b.startIndex);

  // Filter overlapping issues (keep first non-overlapping)
  const issues: TutorIssue[] = [];
  const filteredWithPos: IssueWithPos[] = [];
  let lastEnd = -1;
  for (const iss of rawIssues) {
    if (iss.startIndex >= lastEnd) {
      filteredWithPos.push(iss);
      issues.push(iss);
      lastEnd = iss.startIndex + iss.original.length;
    }
  }

  // Build Stage 2 marked speech segments directly from sorted non-overlapping issues
  let stage2Marked: EssaySegment[] = [];
  let currentPos = 0;
  for (const iss of filteredWithPos) {
    if (iss.startIndex > currentPos) {
      stage2Marked.push({ type: 'text', text: cleanSpoken.slice(currentPos, iss.startIndex) });
    }
    const match = cleanSpoken.slice(iss.startIndex, iss.startIndex + iss.original.length);
    if (iss.corrected.includes('(remove')) {
      stage2Marked.push({ type: 'del', text: match, issueId: iss.id });
    } else {
      stage2Marked.push({ type: 'replace', text: match, to: iss.corrected, issueId: iss.id });
    }
    currentPos = iss.startIndex + iss.original.length;
  }
  if (currentPos < cleanSpoken.length) {
    stage2Marked.push({ type: 'text', text: cleanSpoken.slice(currentPos) });
  }
  if (stage2Marked.length === 0) {
    stage2Marked = [{ type: 'text', text: cleanSpoken }];
  }

  // 2. Score Calculations (FC, LR, GRA, PR)
  let fcBand = 6.5;
  let lrBand = 6.0;
  let graBand = 6.0;
  let prBand = 6.5;

  // Fluency & Coherence adjustments
  if (wordCount < 15) {
    fcBand = 5.0;
  } else if (wordCount < 30) {
    fcBand = 6.0;
  } else if (wordCount > 60 && fluency.fillerRatio < 0.05) {
    fcBand = 7.5;
  } else if (wordCount > 40) {
    fcBand = 7.0;
  }
  if (fluency.fillerRatio > 0.12) {
    fcBand = Math.max(5.0, fcBand - 1.0);
  }

  // Grammatical Range & Accuracy adjustments
  const highSeverityGrammar = issues.filter(i => i.severity === 'High');
  if (highSeverityGrammar.length >= 3) {
    graBand = 5.0;
  } else if (highSeverityGrammar.length >= 1) {
    graBand = 5.5;
  } else if (issues.length === 0 && wordCount > 40) {
    graBand = 7.5;
  } else if (issues.length === 0) {
    graBand = 7.0;
  } else {
    graBand = 6.0;
  }

  // Lexical Resource adjustments
  const hasBand8Vocab = Object.keys(SPOKEN_BAND8_UPGRADES).some(k => 
    cleanSpoken.toLowerCase().includes(SPOKEN_BAND8_UPGRADES[k].upgraded.toLowerCase().slice(0, 8))
  );
  if (hasBand8Vocab) {
    lrBand = 7.5;
  } else if (wordCount > 45) {
    lrBand = 6.5;
  } else {
    lrBand = 6.0;
  }

  // Pronunciation estimation (cadence, contractions, linkings)
  const hasContractions = /\b(I'm|I've|don't|can't|it's|we've|that's)\b/i.test(cleanSpoken);
  if (hasContractions && fluency.fillerRatio < 0.06) {
    prBand = 7.5;
  } else if (hasContractions) {
    prBand = 7.0;
  } else {
    prBand = 6.5;
  }

  const overallBand = roundIeltsBand([fcBand, lrBand, graBand, prBand]);

  // 3. Criteria Breakdown
  const criteria: SpeakingCriterionScore[] = [
    {
      key: 'FC',
      name: 'Fluency & Coherence',
      band: fcBand,
      comment: fluency.fillerRatio > 0.08
        ? `Noticeable vocalized hesitations (${fluency.fillerCount} fillers like "um" or "like"). Candidate can maintain speech but occasionally loses rhythm.`
        : `Maintained a steady conversational flow at ~${fluency.wordsPerMinute} words per minute. Ideas were conveyed without prolonged silences.`,
      commentSi: fluency.fillerRatio > 0.08
        ? `කථනයේදී "um" හෝ "like" වැනි අනවශ්‍ය වචන භාවිතය හේතුවෙන් චතුරතාව මඳක් අඩුවී ඇත.`
        : `මනා කථන වේගයකින් හා චතුරතාවයකින් යුතුව අදහස් ප්‍රකාශ කරන ලදී.`,
      toReach8: 'Eliminate hesitation fillers entirely and link contrasting points using mature discourse markers like "having said that" or "as a consequence".'
    },
    {
      key: 'LR',
      name: 'Lexical Resource',
      band: lrBand,
      comment: hasBand8Vocab
        ? 'Commendable usage of natural spoken idiomatic expressions and specific vocabulary.'
        : 'Vocabulary is adequate for communication, but relies on common everyday words ("good", "a lot of", "big").',
      commentSi: hasBand8Vocab
        ? 'ඉහළ මට්ටමේ වාග්කෝෂ සහ සාමාන්‍ය කතාබහට ඔබින යෙදුම් මනාව යොදා ඇත.'
        : 'අදහස් සන්නිවේදනය ප්‍රමාණවත් නමුත් සරල වචන මත නිතර යැපේ.',
      toReach8: 'Deploy idiomatic collocations naturally, such as "a double-edged sword", "broaden my horizons", and "thoroughly rewarding".'
    },
    {
      key: 'GRA',
      name: 'Grammatical Range & Accuracy',
      band: graBand,
      comment: issues.length > 0
        ? `Contains noticeable spoken slips (${issues.map(i => i.title).slice(0, 2).join(', ')}). Minor subject-verb agreement or preposition issues.`
        : 'Demonstrates good grammatical control with a sound mix of compound and complex clauses.',
      commentSi: issues.length > 0
        ? `කතා කිරීමේදී සුළු ව්‍යාකරණමය දෝෂ කිහිපයක් දක්නට ලැබුණි.`
        : `ව්‍යාකරණමය වශයෙන් නිවැරදි හා සංකීර්ණ වාක්‍ය සාර්ථකව භාවිත කර ඇත.`,
      toReach8: 'Ensure third-person singular and plural subject agreement remain strictly accurate even when speaking at conversational speed.'
    },
    {
      key: 'PR',
      name: 'Pronunciation & Intonation',
      band: prBand,
      comment: hasContractions
        ? 'Natural rhythm and conversational cadence with standard spoken contractions ("I\'ve", "it\'s"). In Cambridge IELTS, international regional accents (British, South Asian, Australian, American) are completely acceptable as long as sounds, word stress, and thought groups are clear.'
        : 'Speech is generally clear and intelligible across international regional accents, though rhythm can be enhanced with dynamic sentence stress, natural connected speech, and thought-group pausing.',
      commentSi: hasContractions
        ? 'ස්වාභාවික උච්චාරණය සහ කථන රිද්මය මනාව පවත්වාගෙන යයි. ජාත්‍යන්තර උච්චාරණ විලාසයන් (British, South Asian ආදී) IELTS විභාගයේදී සම්පූර්ණයෙන්ම පිළිගනු ලැබේ.'
        : 'පැහැදිලි උච්චාරණයක් ඇතත්, ස්වාභාවික රිද්මය සහ වාක්‍ය ආතතිය (sentence stress) තවදුරටත් වර්ධනය කරගත හැක.',
      toReach8: 'Deploy rhythm and contrastive stress on key evaluative words; link words naturally without robotic word-by-word separation.'
    }
  ];

  // 4. Main Problems
  const mainProblems: MainProblem[] = [];
  if (issues.length > 0) {
    mainProblems.push({
      severity: 'High',
      title: 'Spoken Grammatical Slips',
      description: `Detected ${issues.length} grammatical slip(s) in your response, including: ${issues.map(i => i.title).slice(0, 2).join('; ')}.`,
      descriptionSi: `ඔබගේ කථනයේදී ව්‍යාකරණ දෝෂ ${issues.length}ක් හඳුනා ගන්නා ලදී.`
    });
  }
  if (fluency.fillerCount >= 2) {
    mainProblems.push({
      severity: 'Medium',
      title: 'Vocalized Fillers ("um", "like", "you know")',
      description: `You used ${fluency.fillerCount} filler pause(s). In IELTS Speaking, pauses should be silent or bridged with conversational discourse markers.`,
      descriptionSi: `කතා කිරීමේදී අනවශ්‍ය පිරවුම් වචන ${fluency.fillerCount}ක් යෙදී ඇත.`
    });
  }
  if (!hasBand8Vocab) {
    mainProblems.push({
      severity: 'Medium',
      title: 'Reliance on Basic Conversational Vocabulary',
      description: 'Your speech relied on everyday words ("good", "I think", "a lot of"). Examiners award Band 8 for flexible, idiomatic phrasing.',
      descriptionSi: 'සාමාන්‍ය එදිනෙදා සරල වචන වෙනුවට Band 8 මට්ටමේ උසස් කථන යෙදුම් භාවිත කළ යුතුය.'
    });
  }

  // 5. Stage 3 Granular Upgrades
  const band8Edits = generateSpokenUpgradeSegments(cleanSpoken);

  // 6. Stage 4 Model Answer
  const band8ModelAnswer = topicContext?.sampleBand8Answer || 
    `Well, from my perspective, this is a multi-faceted matter. When contemplating "${question}", I am firmly convinced that one must strike a delicate balance between immediate practicality and long-term consequences. In my experience, cultivating a proactive approach has yielded thoroughly rewarding outcomes, not only bolstering personal confidence but also broadening one's broader worldview.`;

  // 7. Spoken Examiner Real-Time Audio Response
  let examinerSpokenFeedback = '';
  if (issues.length > 0) {
    const firstIssue = issues[0];
    examinerSpokenFeedback = `Thank you for sharing your thoughts. You expressed your ideas with good clarity. However, watch out for ${firstIssue.title.toLowerCase()}; for example, instead of "${firstIssue.original}", say "${firstIssue.corrected}". Overall, your speaking achieved Band ${formatBand(overallBand)}. Let's look at your detailed breakdown.`;
  } else if (overallBand >= 7.5) {
    examinerSpokenFeedback = `Excellent delivery! Your fluency was smooth and your vocabulary sounded natural and idiomatic. You scored a strong Band ${formatBand(overallBand)}. Take a look at the live score simulator to see how subtle Band 8 upgrades boost your performance even further.`;
  } else {
    examinerSpokenFeedback = `Good effort! You answered the prompt directly. To push your score towards Band 8, focus on replacing basic words with rich collocations and varied discourse markers. Your current estimate is Band ${formatBand(overallBand)}. Let's review the correction pass below.`;
  }

  return {
    id: `spk-eval-${Date.now()}`,
    turnIndex: 1,
    question,
    spokenText: cleanSpoken,
    overallBand,
    confidence: 'High',
    criteria,
    mainProblems,
    markedSpeech: stage2Marked,
    issues,
    band8Edits,
    stage2Criteria: {
      FC: fcBand,
      LR: lrBand,
      GRA: graBand,
      PR: prBand
    },
    stage2Band: overallBand,
    band8ModelAnswer,
    band8AudioTips: topicContext?.examinerTips || [
      'Adopt a relaxed, conversational posture to maintain natural pitch variation.',
      'Paraphrase smoothly when searching for a word rather than freezing or using "um".',
      'Use idiomatic discourse markers to buy yourself 2-3 seconds of formulation time.'
    ],
    examinerSpokenFeedback,
    examinerSpokenFeedbackSi: `ස්තූතියි! ඔබගේ අදහස් පැහැදිලියි. ව්‍යාකරණ සහ උසස් කථන යෙදුම් කෙරෙහි සැලකිලිමත් වීමෙන් Band 8 වෙත ළඟා විය හැක.`,
    nextFollowUpQuestion: topicContext?.questions[1] || 'Could you elaborate on why this particular aspect holds significance for you?',
    fluencyMetrics: fluency
  };
}

/* ------------------------------------------------------------------ */
/* Gemini Online Spoken Evaluator API                                 */
/* ------------------------------------------------------------------ */

export async function evaluateSpokenTurnWithGemini(
  apiKey: string,
  model: string,
  question: string,
  spokenText: string,
  topicContext?: SpeakingTopic,
  audioDurationSec: number = 25
): Promise<SpeakingEvaluationReport> {
  if (!apiKey || !apiKey.trim()) {
    return evaluateSpokenTurnLocally(question, spokenText, topicContext, audioDurationSec);
  }

  const prompt = `You are a certified senior IELTS Speaking Examiner. Evaluate the following spoken candidate transcript in response to the question.
QUESTION: "${question}"
CANDIDATE SPOKEN TRANSCRIPT: "${spokenText}"

Evaluate strictly according to official IELTS Speaking criteria:
1. Fluency and Coherence (FC)
2. Lexical Resource (LR)
3. Grammatical Range and Accuracy (GRA)
4. Pronunciation & Intonation (PR)

Respond strictly in valid JSON format matching this schema:
{
  "overallBand": 6.5,
  "criteria": [
    {"key": "FC", "name": "Fluency & Coherence", "band": 6.5, "comment": "...", "commentSi": "...", "toReach8": "..."},
    {"key": "LR", "name": "Lexical Resource", "band": 6.0, "comment": "...", "commentSi": "...", "toReach8": "..."},
    {"key": "GRA", "name": "Grammar", "band": 6.0, "comment": "...", "commentSi": "...", "toReach8": "..."},
    {"key": "PR", "name": "Pronunciation", "band": 6.5, "comment": "...", "commentSi": "...", "toReach8": "..."}
  ],
  "mainProblems": [
    {"severity": "High", "title": "...", "description": "...", "descriptionSi": "..."}
  ],
  "issues": [
    {
      "id": "iss-1",
      "title": "Subject-Verb Agreement",
      "category": "Grammar",
      "severity": "High",
      "original": "people is",
      "corrected": "people are",
      "why": "...",
      "whySi": "...",
      "rule": "..."
    }
  ],
  "band8ModelAnswer": "Native Band 8.5/9.0 spoken answer...",
  "examinerSpokenFeedback": "Short spoken response (2-3 sentences) from examiner speaking directly to the candidate...",
  "nextFollowUpQuestion": "A natural follow-up question for the next conversational turn..."
}`;

  const candidates = [
    ...getFastVoiceModelCandidates(model, apiKey),
    ...(await discoverFastVoiceModelsForKey(apiKey))
  ].filter((m, idx, arr) => Boolean(m) && arr.indexOf(m) === idx);

  for (const candidateModel of candidates) {
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 6000);

      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(candidateModel)}:generateContent?key=${encodeURIComponent(apiKey)}`;
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          generationConfig: { temperature: 0.2, responseMimeType: 'application/json' }
        })
      });

      clearTimeout(timeoutId);

      if (!response.ok) {
        if (response.status === 404) {
          markDeadGeminiModel(candidateModel, apiKey);
        }
        if ([400, 404, 429, 500, 503].includes(response.status)) continue;
        break;
      }

      markVerifiedFastVoiceModel(candidateModel, apiKey);

      const data = await response.json();
      const candidateText = data?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!candidateText) continue;

      const parsed = JSON.parse(candidateText);
      const localFallback = evaluateSpokenTurnLocally(question, spokenText, topicContext, audioDurationSec);

      return {
        id: `gemini-spk-${Date.now()}`,
        turnIndex: 1,
        question,
        spokenText,
        overallBand: typeof parsed.overallBand === 'number' ? parsed.overallBand : localFallback.overallBand,
        confidence: 'High',
        criteria: Array.isArray(parsed.criteria) ? parsed.criteria : localFallback.criteria,
        mainProblems: Array.isArray(parsed.mainProblems) ? parsed.mainProblems : localFallback.mainProblems,
        markedSpeech: localFallback.markedSpeech,
        issues: Array.isArray(parsed.issues) && parsed.issues.length > 0 ? parsed.issues : localFallback.issues,
        band8Edits: localFallback.band8Edits,
        stage2Criteria: localFallback.stage2Criteria,
        stage2Band: localFallback.stage2Band,
        band8ModelAnswer: parsed.band8ModelAnswer || localFallback.band8ModelAnswer,
        band8AudioTips: topicContext?.examinerTips || localFallback.band8AudioTips,
        examinerSpokenFeedback: parsed.examinerSpokenFeedback || localFallback.examinerSpokenFeedback,
        examinerSpokenFeedbackSi: localFallback.examinerSpokenFeedbackSi,
        nextFollowUpQuestion: parsed.nextFollowUpQuestion || localFallback.nextFollowUpQuestion,
        fluencyMetrics: localFallback.fluencyMetrics
      };
    } catch {
      continue;
    }
  }

  return evaluateSpokenTurnLocally(question, spokenText, topicContext, audioDurationSec);
}

/* ------------------------------------------------------------------ */
/* Phase 1 & 2: Diagnostic Baseline Questions & Storage               */
/* ------------------------------------------------------------------ */

export const DIAGNOSTIC_QUESTIONS: DiagnosticQuestion[] = [
  {
    id: 'diag-q1-study-alone',
    part: 1,
    number: 1,
    total: 3,
    question: 'Do you prefer studying alone or studying with other people? Why?',
    guidance: "Aim for a natural answer of around 20–30 seconds. Don't memorise or try to use difficult words. Answer as you normally would in the exam.",
    guidanceSi: 'තත්පර 20-30 ක පමණ ස්වාභාවික පිළිතුරක් ලබා දෙන්න. පාඩම් කළ වචන යෙදීමට උත්සාහ නොකර සාමාන්‍ය ලෙස පිළිතුරු දෙන්න.',
    sampleBand5Answer: 'To be honest, I prefer studying alone because it is very quiet and I can concentrate much better. When I study with friends, we usually talk too much and waste time.',
    sampleBand8Answer: 'Without hesitation, I gravitate toward solitary study rather than collaborative sessions. Working independently allows me to tailor my cognitive pacing and completely eliminates the inevitable social distractions that emerge during group environments.'
  },
  {
    id: 'diag-q2-favourite-time',
    part: 1,
    number: 2,
    total: 3,
    question: 'What is your favourite time of day to study or work, and why?',
    guidance: 'Speak naturally for about 20–30 seconds. Focus on giving one clear reason with a simple everyday example.',
    guidanceSi: 'තත්පර 20-30 ක් කතා කරන්න. එක් පැහැදිලි හේතුවක් සමඟ සරල උදාහරණයක් ඉදිරිපත් කරන්න.',
    sampleBand5Answer: 'My favourite time to study is early in the morning, around 6 AM, because my mind is fresh and my house is peaceful before everyone wakes up.',
    sampleBand8Answer: 'I am definitely an early riser; my peak productivity window occurs at the break of dawn. At that hour, ambient distractions are virtually non-existent, which enables deep immersion in challenging intellectual tasks.'
  },
  {
    id: 'diag-q3-interesting-teacher',
    part: 1,
    number: 3,
    total: 3,
    question: 'Can you describe an interesting teacher or person who helped you learn something new?',
    guidance: 'Give a 30–40 second answer. Try to use past tense verbs accurately (such as was, taught, helped).',
    guidanceSi: 'තත්පර 30-40 ක පිළිතුරක් දෙන්න. අතීත කාල ක්‍රියාපද (was, taught, helped) නිවැරදිව භාවිත කිරීමට උත්සාහ කරන්න.',
    sampleBand5Answer: 'In high school, my science teacher Mr. Silva was very kind. He always explained difficult lessons patiently and used everyday examples that made science easy to understand.',
    sampleBand8Answer: 'I vividly recall my secondary school chemistry instructor, who possessed an exceptional pedagogical gift. Rather than relying on rote memorization, he structured our curriculum around hands-on empirical demonstrations, instilling in us a lifelong scientific curiosity.'
  }
];

const ADAPTIVE_PROGRESS_STORAGE_KEY = 'ielts_speaking_adaptive_progress_v1';

export const DEFAULT_INITIAL_DIAGNOSTIC_POINT: ProgressSessionPoint = {
  id: 'sess-1',
  sessionNumber: 1,
  sessionLabel: 'Session 1 (Diagnostic Baseline)',
  internalDecimalScore: 4.0,
  officialBand: 4.0,
  completedTasks: ['Baseline Assessment Initialized'],
  notes: 'Working assumption: Band 4.0. Identifying smallest useful improvements.'
};

export function loadDiagnosticProgress(): ProgressSessionPoint[] {
  if (typeof window === 'undefined') return [DEFAULT_INITIAL_DIAGNOSTIC_POINT];
  try {
    const raw = localStorage.getItem(ADAPTIVE_PROGRESS_STORAGE_KEY);
    if (!raw) {
      return [DEFAULT_INITIAL_DIAGNOSTIC_POINT];
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) {
      return [DEFAULT_INITIAL_DIAGNOSTIC_POINT];
    }

    const sanitized: ProgressSessionPoint[] = parsed
      .filter((item): item is Record<string, any> => item && typeof item === 'object')
      .map((item, idx) => ({
        id: typeof item.id === 'string' && item.id ? item.id : `sess-${idx + 1}`,
        sessionNumber: typeof item.sessionNumber === 'number' && !isNaN(item.sessionNumber) ? item.sessionNumber : idx + 1,
        sessionLabel: typeof item.sessionLabel === 'string' && item.sessionLabel ? item.sessionLabel : `Session ${idx + 1}`,
        internalDecimalScore: typeof item.internalDecimalScore === 'number' && !isNaN(item.internalDecimalScore)
          ? Number(item.internalDecimalScore.toFixed(1))
          : 4.0,
        officialBand: typeof item.officialBand === 'number' && !isNaN(item.officialBand)
          ? item.officialBand
          : 4.0,
        completedTasks: Array.isArray(item.completedTasks) ? item.completedTasks.map(String) : [],
        notes: typeof item.notes === 'string' ? item.notes : ''
      }));

    return sanitized.length > 0 ? sanitized : [DEFAULT_INITIAL_DIAGNOSTIC_POINT];
  } catch (err) {
    console.warn('Could not parse adaptive progress from storage, resetting to default:', err);
    return [DEFAULT_INITIAL_DIAGNOSTIC_POINT];
  }
}

export function saveDiagnosticProgress(points: ProgressSessionPoint[]): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(ADAPTIVE_PROGRESS_STORAGE_KEY, JSON.stringify(points));
  } catch (e) {
    console.error('Failed to save adaptive progress:', e);
  }
}

/* ------------------------------------------------------------------ */
/* Gemini Multimodal Audio-to-Text Transcription Fallback             */
/* ------------------------------------------------------------------ */

async function blobToBase64Fast(blob: Blob): Promise<string> {
  const buf = await blob.arrayBuffer();
  const bytes = new Uint8Array(buf);
  const CHUNK = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += CHUNK) {
    binary += String.fromCharCode.apply(
      null,
      bytes.subarray(i, Math.min(i + CHUNK, bytes.length)) as unknown as number[]
    );
  }
  return btoa(binary);
}

/**
 * Self-Healing Multimodal Gemini Voice Model Resolver (2026+ Google AI Studio Compatible):
 * - Prioritizes active Gemini 3 Flash / 3.1 Flash-Lite / Rolling `gemini-flash-latest` models (authorized for ALL new & existing users).
 * - Immediately blacklists any retired/blocked model returning HTTP 404 (e.g. `gemini-2.5-flash` / `gemini-2.0-flash` on new keys) so it is NEVER retried!
 * - Dynamically queries `/v1beta/models` for multimodal `generateContent` models if static candidates fail.
 */
const VERIFIED_VOICE_MODEL_STORAGE = 'ielts_verified_fast_voice_model_v3';
const DEAD_MODELS_STORAGE = 'ielts_dead_gemini_models_v1';

const verifiedByKeySuffix = new Map<string, string>();
const deadModelsByKeySuffix = new Map<string, Set<string>>();
const discoveredModelsByKeySuffix = new Map<string, string[]>();

function keySuffixId(apiKey?: string): string {
  const clean = (apiKey || '').trim();
  return clean ? clean.slice(-8) : 'default';
}

function getDeadSet(apiKey?: string): Set<string> {
  const k = keySuffixId(apiKey);
  let set = deadModelsByKeySuffix.get(k);
  if (!set) {
    set = new Set<string>();
    if (typeof window !== 'undefined') {
      try {
        const raw = sessionStorage.getItem(`${DEAD_MODELS_STORAGE}_${k}`);
        if (raw) {
          const arr = JSON.parse(raw);
          if (Array.isArray(arr)) arr.forEach(m => set!.add(String(m)));
        }
      } catch {}
    }
    deadModelsByKeySuffix.set(k, set);
  }
  return set;
}

export function markDeadGeminiModel(modelId: string, apiKey?: string): void {
  const cleanModel = (modelId || '').trim().replace(/^models\//, '');
  if (!cleanModel) return;
  const k = keySuffixId(apiKey);
  const dead = getDeadSet(apiKey);
  dead.add(cleanModel);
  if (verifiedByKeySuffix.get(k) === cleanModel) {
    verifiedByKeySuffix.delete(k);
    if (typeof window !== 'undefined') {
      try { localStorage.removeItem(`${VERIFIED_VOICE_MODEL_STORAGE}_${k}`); } catch {}
    }
  }
  if (typeof window !== 'undefined') {
    try {
      sessionStorage.setItem(`${DEAD_MODELS_STORAGE}_${k}`, JSON.stringify(Array.from(dead)));
    } catch {}
  }
}

function getStickyVerifiedModel(apiKey?: string): string | null {
  const k = keySuffixId(apiKey);
  const mem = verifiedByKeySuffix.get(k);
  const dead = getDeadSet(apiKey);
  if (mem && !dead.has(mem)) return mem;
  if (typeof window !== 'undefined') {
    try {
      const stored = localStorage.getItem(`${VERIFIED_VOICE_MODEL_STORAGE}_${k}`);
      if (stored && !dead.has(stored)) {
        verifiedByKeySuffix.set(k, stored);
        return stored;
      }
    } catch {}
  }
  return null;
}

export function markVerifiedFastVoiceModel(modelId: string, apiKey?: string): void {
  const cleanModel = (modelId || '').trim().replace(/^models\//, '');
  if (!cleanModel || cleanModel.includes('pro')) return;
  const k = keySuffixId(apiKey);
  verifiedByKeySuffix.set(k, cleanModel);
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(`${VERIFIED_VOICE_MODEL_STORAGE}_${k}`, cleanModel);
    } catch {}
  }
}

function isMultimodalCapableGeminiModel(modelId: string): boolean {
  const m = modelId.toLowerCase();
  if (!m.startsWith('gemini-')) return false;
  if (
    /(-tts|-image|imagen|embedding|robotics|computer-use|deep-research|thinking-exp|learnlm|aqa|vision|1\.0|1\.5|3\.8)/.test(
      m
    )
  ) {
    return false;
  }
  return true;
}

function scoreVoiceModelSpeed(modelId: string): number {
  const m = modelId.toLowerCase();
  if (m.includes('3.1-flash-lite')) return 100;
  if (m.includes('3-flash')) return 96;
  if (m.includes('3.1-flash')) return 95;
  if (m.includes('flash-lite-latest')) return 92;
  if (m.includes('flash-latest')) return 90;
  if (m.includes('2.5-flash-lite')) return 86;
  if (m.includes('flash-lite')) return 84;
  if (m.includes('flash')) return 75;
  if (m.includes('pro')) return 25;
  return 40;
}

export async function discoverFastVoiceModelsForKey(apiKey?: string): Promise<string[]> {
  const cleanKey = (apiKey || '').trim();
  if (!cleanKey) return [];
  const k = keySuffixId(cleanKey);
  const dead = getDeadSet(cleanKey);
  const cached = discoveredModelsByKeySuffix.get(k);
  if (cached && cached.length > 0) {
    return cached.filter(m => !dead.has(m));
  }
  try {
    const all = await listAvailableGeminiModels(cleanKey);
    const ranked = all
      .map(m => m.replace(/^models\//, '').trim())
      .filter(isMultimodalCapableGeminiModel)
      .sort((a, b) => scoreVoiceModelSpeed(b) - scoreVoiceModelSpeed(a));
    if (ranked.length > 0) {
      discoveredModelsByKeySuffix.set(k, ranked);
    }
    return ranked.filter(m => !dead.has(m));
  } catch {
    return [];
  }
}

export function getFastVoiceModelCandidates(requestedModel?: string, apiKey?: string): string[] {
  const dead = getDeadSet(apiKey);
  const sticky = getStickyVerifiedModel(apiKey);
  const cleaned = (requestedModel || '').trim().replace(/^models\//, '');
  const isFastUserSelected =
    cleaned &&
    isMultimodalCapableGeminiModel(cleaned) &&
    !cleaned.includes('pro') &&
    !dead.has(cleaned);

  const discovered = discoveredModelsByKeySuffix.get(keySuffixId(apiKey)) || [];

  const ordered = [
    sticky,
    'gemini-3.1-flash-lite-preview',
    'gemini-flash-lite-latest',
    'gemini-3-flash-preview',
    'gemini-flash-latest',
    'gemini-2.5-flash-lite',
    isFastUserSelected ? cleaned : null,
    ...discovered.filter(m => !m.includes('pro')),
    'gemini-2.5-flash',
    'gemini-2.0-flash',
    ...discovered.filter(m => m.includes('pro'))
  ].filter((m): m is string => typeof m === 'string' && m.length > 0 && !dead.has(m));

  return Array.from(new Set(ordered));
}

/**
 * Eliminates 1.5s–4.0s hidden chain-of-thought reasoning latency on BOTH Gemini 3 (`thinkingLevel: 'MINIMAL'`)
 * and Gemini 2.5 (`thinkingBudget: 0`) Flash voice models so spoken tokens stream in ~220–380ms!
 */
export function applyZeroLatencyThinkingConfig(
  generationConfig: Record<string, any>,
  candidateModel: string
): void {
  const m = (candidateModel || '').toLowerCase();
  if (m.includes('pro')) return;
  if (m.startsWith('gemini-3')) {
    generationConfig.thinkingConfig = { thinkingLevel: 'MINIMAL' };
  } else if (m.startsWith('gemini-2.5-flash') || m.startsWith('gemini-flash')) {
    generationConfig.thinkingConfig = { thinkingBudget: 0 };
  }
}

/**
 * Pre-warms HTTPS / HTTP2 TLS connection, discovers authorized `/v1beta/models`, and locks onto
 * the fastest verified `200 OK` Flash model BEFORE the user finishes speaking!
 */
let geminiWarmupDoneForKey = '';
export function warmUpGeminiVoiceConnection(apiKey?: string): void {
  const cleanKey = (apiKey || '').trim();
  if (!cleanKey || geminiWarmupDoneForKey === cleanKey || typeof window === 'undefined') return;
  geminiWarmupDoneForKey = cleanKey;

  (async () => {
    await discoverFastVoiceModelsForKey(cleanKey);
    const candidates = getFastVoiceModelCandidates(undefined, cleanKey);
    for (const candidate of candidates) {
      try {
        const generationConfig: Record<string, any> = { temperature: 0, maxOutputTokens: 2 };
        applyZeroLatencyThinkingConfig(generationConfig, candidate);
        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(candidate)}:generateContent?key=${encodeURIComponent(cleanKey)}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [{ role: 'user', parts: [{ text: 'hi' }] }],
              generationConfig
            })
          }
        );
        if (res.ok) {
          markVerifiedFastVoiceModel(candidate, cleanKey);
          return;
        }
        if (res.status === 404) {
          markDeadGeminiModel(candidate, cleanKey);
        }
      } catch {}
    }
  })();
}

export interface GeminiAudioTranscribeOptions {
  /** Set true when audioBlob is ALREADY a conditioned 16kHz mono WAV from createLive16kPcmCapture (skips duplicate decode/resample!) */
  isPreConditionedWav?: boolean;
  /** Lightweight rolling partial mode while the user is still speaking */
  isLiveRollingChunk?: boolean;
  /** Optional external AbortSignal (used to cancel speculative pause STT if user resumes speaking!) */
  signal?: AbortSignal;
  /** Fires live as streaming transcription tokens arrive */
  onPartialTranscript?: (partial: string) => void;
  /** Optional custom timeout in ms (defaults to fast 4200ms) */
  timeoutMs?: number;
}

export async function transcribeAudioBlobWithGemini(
  apiKey: string,
  model: string,
  audioBlob: Blob,
  lang: string = 'en-GB',
  options?: GeminiAudioTranscribeOptions
): Promise<string> {
  if (!apiKey || !apiKey.trim()) {
    throw new Error('Gemini API key is required for audio transcription.');
  }
  if (!audioBlob || audioBlob.size === 0) {
    throw new Error('No recorded audio available to transcribe.');
  }

  // Avoid duplicate decoding/resampling if caller already captured live 16kHz conditioned WAV!
  let uploadBlob: Blob = audioBlob;
  let uploadMime = (audioBlob.type || 'audio/webm').split(';')[0].trim() || 'audio/webm';
  if (options?.isPreConditionedWav) {
    uploadMime = 'audio/wav';
  } else {
    try {
      const conditioned = await prepareStudioWavFromBlob(audioBlob);
      if (!conditioned) {
        return '';
      }
      uploadBlob = conditioned.wavBlob;
      uploadMime = 'audio/wav';
    } catch {
      // Fallback to original browser blob if Web Audio decoding fails on an exotic codec
    }
  }

  const base64Audio = await blobToBase64Fast(uploadBlob);
  let candidateModels = getFastVoiceModelCandidates(model, apiKey);
  if (candidateModels.length === 0) {
    candidateModels = await discoverFastVoiceModelsForKey(apiKey);
  }

  // Ultra-compact prompt for rolling live micro-chunks vs full turn verbatim prompt
  const prompt = options?.isLiveRollingChunk
    ? `Transcribe ONLY exact spoken English words heard (${lang}, 0% grammar correction, empty if silence):`
    : `STRICT 0%-AUTOCORRECT ENGLISH ACOUSTIC TRANSCRIBER (speaker accent: ${lang}, including Sri Lankan / South Asian / British / US English).
RULES:
1. Output ONLY spoken English words heard in the audio. NEVER output Hindi/Indic words ("main hun","ek","amma","kya") for noise/mumbles.
2. Transcribe EVERY word literally as spoken with 0% grammar correction, 0% word substitution, 0% added/deleted words:
   - Keep exact learner forms: "I buyed some clothes", "I goed home", "Yesterday I go to shopping", "She don't like", "I didn't went", "What you mean", "I developed AI tool", "with a friends".
3. Add basic punctuation (. ? ,) from intonation ONLY without altering any word.
4. If silent, breathing, or unintelligible noise, output empty string. Output ONLY raw transcript text.`;

  let lastError: Error | null = null;
  const perAttemptTimeout = options?.timeoutMs || (options?.isLiveRollingChunk ? 2400 : 4200);
  let didLiveDiscoveryRetry = false;

  for (let idx = 0; idx < candidateModels.length; idx++) {
    const candidateModel = candidateModels[idx];
    if (options?.signal?.aborted) return '';
    const controller = new AbortController();
    const onExternalAbort = () => controller.abort();
    options?.signal?.addEventListener('abort', onExternalAbort, { once: true });
    const timeoutId = setTimeout(() => controller.abort(), perAttemptTimeout);

    const generationConfig: Record<string, any> = {
      temperature: 0.0,
      maxOutputTokens: options?.isLiveRollingChunk ? 96 : 320
    };
    applyZeroLatencyThinkingConfig(generationConfig, candidateModel);

    try {
      const streamUrl = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(candidateModel)}:streamGenerateContent?alt=sse&key=${encodeURIComponent(apiKey)}`;
      const response = await fetch(streamUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          contents: [
            {
              role: 'user',
              parts: [
                { text: prompt },
                { inlineData: { mimeType: uploadMime, data: base64Audio } }
              ]
            }
          ],
          generationConfig
        })
      });

      if (!response.ok) {
        clearTimeout(timeoutId);
        options?.signal?.removeEventListener('abort', onExternalAbort);
        const errText = await response.text().catch(() => response.statusText);
        if (response.status === 404) {
          markDeadGeminiModel(candidateModel, apiKey);
        }
        lastError = new Error(
          `Gemini audio transcription error (${response.status}): ${errText.slice(0, 120)}`
        );
        // If we hit the end of static candidates due to 404s, dynamically discover authorized models on this key!
        if (idx === candidateModels.length - 1 && !didLiveDiscoveryRetry && !options?.isLiveRollingChunk) {
          didLiveDiscoveryRetry = true;
          const discovered = await discoverFastVoiceModelsForKey(apiKey);
          for (const dm of discovered) {
            if (!candidateModels.includes(dm)) candidateModels.push(dm);
          }
        }
        if ([400, 404, 429, 500, 503].includes(response.status)) {
          continue;
        }
        throw lastError;
      }

      markVerifiedFastVoiceModel(candidateModel, apiKey);

      let accumulated = '';
      if (response.body && typeof response.body.getReader === 'function') {
        const reader = response.body.getReader();
        const decoder = new TextDecoder('utf-8');
        let sseBuf = '';
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          sseBuf += decoder.decode(value, { stream: true });
          const lines = sseBuf.split('\n');
          sseBuf = lines.pop() || '';
          for (const rawLine of lines) {
            const line = rawLine.trim();
            if (!line.startsWith('data:')) continue;
            const payload = line.slice(5).trim();
            if (!payload || payload === '[DONE]') continue;
            try {
              const parsed = JSON.parse(payload);
              const delta = parsed?.candidates?.[0]?.content?.parts?.[0]?.text || '';
              if (delta) {
                accumulated += delta;
                options?.onPartialTranscript?.(accumulated.trim());
              }
            } catch {}
          }
        }
      } else {
        const data = await response.json();
        accumulated = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
      }
      clearTimeout(timeoutId);
      options?.signal?.removeEventListener('abort', onExternalAbort);

      const rawTranscript = accumulated
        .replace(/^["'“”`]+|["'“”`]+$/g, '')
        .replace(/^\s*(?:transcript|output|spoken)\s*:\s*/i, '')
        .trim();

      if (!rawTranscript || /^\[?(?:silence|inaudible|no speech|blank_audio)\]?$/i.test(rawTranscript)) {
        return '';
      }

      return rawTranscript;
    } catch (err: any) {
      clearTimeout(timeoutId);
      options?.signal?.removeEventListener('abort', onExternalAbort);
      if (options?.signal?.aborted) return '';
      lastError = err instanceof Error ? err : new Error(String(err));
    }
  }

  throw lastError || new Error('Gemini audio transcription failed.');
}

/**
 * Automatically restores punctuation, commas, sentence breaks, and capitalization
 * for raw spoken speech recognition transcripts.
 */
export function punctuateSpokenTranscript(rawText: string): string {
  if (!rawText || !rawText.trim()) return '';

  let text = rawText.trim().replace(/\s+/g, ' ');

  // 1. Spoken verbal punctuation commands (Candidate says "period", "full stop", "comma", etc.)
  // Temporarily protect legitimate noun uses of "period" (e.g. "period of time", "during that period", "study period")
  const protectedPeriodPhrases: string[] = [];
  text = text.replace(
    /\b(?:(?:a|an|the|this|that|long|short|time|brief|extended|certain|entire|given|study|exam|trial|grace|notice|probation)\s+period|period\s+(?:of|in|for|over|between|from|after|before|during))\b/gi,
    (match) => {
      const placeholder = `___PROT_PERIOD_${protectedPeriodPhrases.length}___`;
      protectedPeriodPhrases.push(match);
      return placeholder;
    }
  );

  text = text.replace(/\s*\bfull\s*stop\b\s*/gi, '. ');
  text = text.replace(/\s*\bperiod\b\s*/gi, '. ');
  text = text.replace(/\s*\bquestion\s*mark\b\s*/gi, '? ');
  text = text.replace(/\s*\b(?:exclamation\s*mark|exclamation\s*point)\b\s*/gi, '! ');
  text = text.replace(/([a-zA-Z0-9])\s+\bdot\b\s+([a-zA-Z0-9])/gi, '$1. $2');
  text = text.replace(/\s*\bcomma\b\s*(?!separated|delimited)/gi, ', ');

  // Restore protected period noun phrases
  protectedPeriodPhrases.forEach((orig, idx) => {
    text = text.replace(`___PROT_PERIOD_${idx}___`, orig);
  });

  // 1b. Common Speech-to-Text Acoustic Slips & Phonetic Correction Dictionary
  // Resolves common browser STT homophone/misrecognition errors without penalizing learner
  const phoneticCorrections: [RegExp, string][] = [
    [/\bexplore\s+difference\s+cultures?\b/gi, 'explore different cultures'],
    [/\bexplore\s+different\s+culture\b/gi, 'explore different cultures'],
    [/\bstudy\s+along\b/gi, 'study alone'],
    [/\bstudy\s+lonely\b/gi, 'study alone'],
    [/\bin\s+my\s+pinian\b/gi, 'in my opinion'],
    [/\bin\s+my\s+opinian\b/gi, 'in my opinion'],
    [/\bfrom\s+my\s+prospective\b/gi, 'from my perspective'],
    [/\bdouble\s+edge\s+sword\b/gi, 'double-edged sword'],
    [/\ba\s+lot\s+off\b/gi, 'a lot of'],
    [/\bcoz\b|\bcuz\b/gi, 'because'],
    [/\btraveling\b/gi, 'travelling'],
    [/\bfavorite\b/gi, 'favourite'],
    [/\bcolor\b/gi, 'colour'],
    [/\bcenter\b/gi, 'centre']
  ];
  for (const [pattern, repl] of phoneticCorrections) {
    text = text.replace(pattern, repl);
  }

  // 2. Standalone pronoun 'I' and standard spoken contractions
  text = text.replace(/\bi\b/g, 'I');
  text = text.replace(/\bi'm\b/gi, "I'm");
  text = text.replace(/\bim\b/gi, "I'm");
  text = text.replace(/\bi've\b/gi, "I've");
  text = text.replace(/\bive\b/gi, "I've");
  text = text.replace(/\bi'll\b/gi, "I'll");
  text = text.replace(/\bi'd\b/gi, "I'd");
  text = text.replace(/\bdont\b/gi, "don't");
  text = text.replace(/\bcant\b/gi, "can't");
  text = text.replace(/\bwont\b/gi, "won't");
  text = text.replace(/\barent\b/gi, "aren't");
  text = text.replace(/\bisnt\b/gi, "isn't");
  text = text.replace(/\bwasnt\b/gi, "wasn't");
  text = text.replace(/\bwerent\b/gi, "weren't");
  text = text.replace(/\bdidnt\b/gi, "didn't");
  text = text.replace(/\bdoesnt\b/gi, "doesn't");
  text = text.replace(/\bhasnt\b/gi, "hasn't");
  text = text.replace(/\bhavent\b/gi, "haven't");
  text = text.replace(/\bhadnt\b/gi, "hadn't");
  text = text.replace(/\bcouldnt\b/gi, "couldn't");
  text = text.replace(/\bshouldnt\b/gi, "shouldn't");
  text = text.replace(/\bwouldnt\b/gi, "wouldn't");
  text = text.replace(/\bthats\b/gi, "that's");
  text = text.replace(/\bwhats\b/gi, "what's");
  text = text.replace(/\btheres\b/gi, "there's");
  text = text.replace(/\blets\b/gi, "let's");

  // Non sentence enders (prepositions, conjunctions, copulas, and verb-modifying ADVERBS)
  // Adverbs like 'sometimes', 'usually', 'often' MUST NEVER be split from following verbs
  const nonSentenceEnders = new Set([
    'and', 'but', 'or', 'so', 'because', 'since', 'as', 'if', 'when', 'while', 'although',
    'though', 'that', 'which', 'who', 'whom', 'whose', 'where', 'why', 'how', 'whether',
    'than', 'to', 'for', 'with', 'about', 'in', 'on', 'at', 'by', 'from', 'of', 'into',
    'onto', 'through', 'between', 'before', 'after', 'until', 'unless', 'so that', 'even',
    'is', 'are', 'was', 'were', 'am', 'be', 'been', 'being',
    // Adverbs that modify verbs:
    'sometimes', 'usually', 'often', 'always', 'rarely', 'seldom', 'never', 'already',
    'actually', 'probably', 'definitely', 'certainly', 'mostly', 'mainly', 'simply',
    'really', 'just', 'also', 'still', 'soon', 'currently', 'recently', 'first',
    'initially', 'finally', 'eventually', 'generally', 'normally', 'typically',
    'clearly', 'obviously', 'frankly', 'honestly', 'personally', 'fortunately', 'unfortunately'
  ]);

  // Conversational interjections that should take a comma rather than a full stop
  const commaInterjections = new Set(['well', 'yes', 'no', 'yeah', 'oh', 'ok', 'okay', 'sure']);

  // 3. Discourse markers at beginning of speech or after pauses
  const introMarkers = [
    'well to be honest',
    'to be honest',
    'honestly',
    'to tell you the truth',
    'as a matter of fact',
    'personally speaking',
    'personally',
    'in my opinion',
    'from my perspective',
    'from my point of view',
    'as far as I know',
    'as far as I am concerned',
    'actually',
    'in fact',
    'first of all',
    'to begin with',
    'for example',
    'for instance',
    'on the other hand',
    'on the one hand',
    'furthermore',
    'moreover',
    'in addition',
    'consequently',
    'therefore',
    'however',
    'admittedly',
    'basically',
    'generally speaking',
    'broadly speaking',
    'to sum up',
    'in conclusion',
    'all in all',
    'at the end of the day',
    'as I mentioned before',
    'as I said earlier',
    'well'
  ];

  for (const marker of introMarkers) {
    const startRegex = new RegExp(`^${marker}\\s+(?![,])`, 'i');
    text = text.replace(startRegex, (m) => {
      const cap = m.trim().charAt(0).toUpperCase() + m.trim().slice(1);
      return `${cap}, `;
    });

    const afterPunctRegex = new RegExp(`([.?!]\\s+)${marker}\\s+(?![,])`, 'gi');
    text = text.replace(afterPunctRegex, (_m, p1) => {
      const cap = marker.charAt(0).toUpperCase() + marker.slice(1);
      return `${p1}${cap}, `;
    });
  }

  // 4. Sentence-starting discourse markers inside run-on text -> turn into period + comma
  const sentenceStarters = [
    'however',
    'furthermore',
    'moreover',
    'consequently',
    'therefore',
    'in addition',
    'on the other hand',
    'for example',
    'for instance',
    'another reason is that',
    'another reason is',
    'besides that',
    'to tell you the truth',
    'as a matter of fact',
    'generally speaking',
    'in conclusion',
    'all in all',
    'nowadays',
    'first of all',
    'to begin with'
  ];

  for (const starter of sentenceStarters) {
    const midRegex = new RegExp(`([a-zA-Z0-9])\\s+(${starter})\\s+`, 'gi');
    text = text.replace(midRegex, (match, prevChar, word) => {
      const prevWord = match.trim().split(/\s+/)[0];
      if (nonSentenceEnders.has(prevWord.toLowerCase())) return match;
      const cap = word.charAt(0).toUpperCase() + word.slice(1);
      return `${prevChar}. ${cap}, `;
    });
  }

  // 5. Personal pronoun & demonstrative independent clause boundaries
  const clauseOpeners = [
    'I (?:am|was|will|have|had|do|did|would|could|can|think|believe|feel|prefer|usually|always|often|normally|really|personally|strongly|also|want|need|started|decided|used to|work|study|live|hope|enjoy|like|love)',
    'my (?:father|mother|parents|family|brother|sister|hometown|country|city|school|university|teacher|job|career|hobby|dream|view|opinion|experience|routine|favorite|favourite|ambition|goal)',
    'we (?:are|were|have|had|will|would|can|could|usually|always|often|normally|prefer|live|study|work|plan|decided)',
    'he (?:is|was|will|has|had|does|did|works|lives|always|usually)',
    'she (?:is|was|will|has|had|does|did|works|lives|always|usually)',
    'they (?:are|were|will|have|had|do|did|always|usually|often)',
    'it (?:is|was|will|has|had|seems|looks|sounds|feels|provides|offers|helps|became|becomes)',
    'there (?:is|are|was|were|will be|have been|has been)',
    'this (?:is|was|will|has|gives|provides|means|allows)',
    'that (?:is|was|will|has|gives|provides|means)'
  ].join('|');

  const clauseRegex = new RegExp(`\\b([a-zA-Z0-9]+)\\s+(${clauseOpeners})\\b`, 'gi');
  text = text.replace(clauseRegex, (match, prevWord, opener, offset: number, whole: string) => {
    const lowerPrev = prevWord.toLowerCase();
    // Replaces a former regex lookbehind (crashes iOS Safari < 16.4): keep "what a ... that is" / "how ... that is" intact.
    if (/^that\b/i.test(opener)) {
      const sentenceSoFar = whole.slice(0, offset + match.length - opener.length).split(/[.!?]/).pop() || '';
      if (/\b(?:what an?|how)\b/i.test(sentenceSoFar)) {
        return match;
      }
    }
    if (nonSentenceEnders.has(lowerPrev)) {
      return match;
    }
    if (commaInterjections.has(lowerPrev)) {
      const capOpener = opener.charAt(0).toUpperCase() + opener.slice(1);
      return `${prevWord}, ${capOpener}`;
    }
    const capOpener = opener.charAt(0).toUpperCase() + opener.slice(1);
    return `${prevWord}. ${capOpener}`;
  });

  // 6. Contrasting coordinating conjunctions -> add comma before
  const contrasting = ['but', 'although', 'whereas', 'while', 'even though'];
  for (const c of contrasting) {
    const conjRegex = new RegExp(`([a-zA-Z0-9])\\s+(${c})\\s+`, 'gi');
    text = text.replace(conjRegex, (_m, prevChar, word) => `${prevChar}, ${word} `);
  }

  // 7. Connectors starting a new thought/sentence
  text = text.replace(/([a-zA-Z0-9])\s+(and\s+when|and\s+if|and\s+also|and\s+then|so\s+basically|so\s+in\s+my\s+view)\s+/gi, (_m, prevChar, phrase) => {
    const cap = phrase.charAt(0).toUpperCase() + phrase.slice(1);
    return `${prevChar}. ${cap} `;
  });

  // 7b. Subordinate causal clause with because before personal pronouns
  text = text.replace(/([a-zA-Z0-9])\s+because\s+(it|I|we|they|he|she|this|there)\b/gi, '$1, because $2');

  // 7c. Relative clauses
  text = text.replace(/([a-zA-Z0-9])\s+(which\s+is\s+why|which\s+means|which\s+helps)\s+/gi, '$1, $2 ');

  // 8. When / If dependent clauses -> add comma before main clause
  text = text.replace(/\b(when|if|although|even if)\s+([^,.?!]{4,40}?)\s+(it is|it's|they are|there is|there are|we are|I usually|I always|we usually|we always|it will|we will|I can|we can)\b/gi, 
    (_m, condWord, condition, mainClause) => {
      return `${condWord} ${condition.trim()}, ${mainClause}`;
    }
  );

  // 9. Detect independent clause transitions with third-person pronoun copulas
  text = text.replace(/\b([a-zA-Z0-9]+)\s+(it is|it's|they are|there is|there are|this is)\s+/gi, 
    (match, prevWord, pronounVerb) => {
      if (nonSentenceEnders.has(prevWord.toLowerCase())) {
        return match;
      }
      const capPV = pronounVerb.charAt(0).toUpperCase() + pronounVerb.slice(1);
      return `${prevWord}. ${capPV} `;
    }
  );

  // 9b. Tag questions at sentence end or before new sentence: e.g. ", isn't it?", ", don't you think?"
  text = text.replace(/(?:,\s*|\s+)\b(isn't it|is not it|aren't they|are not they|don't you think|right)\s*([.?!]|$)/gi, ", $1? ");

  // 10. Cleanup duplicate punctuation & spaces
  text = text.replace(/\s*,\s*,+/g, ',');
  text = text.replace(/\s*,\s*\./g, '.');
  text = text.replace(/\s*\.\s*,/g, '.');
  text = text.replace(/\.{2,}/g, '.'); // eliminate repeated periods (e.g. '..' -> '.')
  text = text.replace(/\s*([,.?!])\s*/g, '$1 ');
  text = text.replace(/\s+/g, ' ').trim();

  // 11. Sentence Classification Pass for ?, ! vs .
  const sentenceDelimRegex = /([^.?!]+)([.?!]+|\s*$)/g;
  const sentenceMatches: { content: string; origDelim: string }[] = [];
  let sm: RegExpExecArray | null;
  while ((sm = sentenceDelimRegex.exec(text)) !== null) {
    const rawContent = sm[1].trim();
    if (rawContent) {
      sentenceMatches.push({
        content: rawContent,
        origDelim: sm[2].trim()
      });
    }
  }

  if (sentenceMatches.length > 0) {
    const formattedSentences = sentenceMatches.map((s) => {
      let content = s.content;
      content = content.charAt(0).toUpperCase() + content.slice(1);
      content = content.replace(/\b(i)\b/g, 'I');

      let delim = s.origDelim || '.';

      // Question detection:
      // Wh-inversion: Why do you..., What is..., Where can I..., How does it...
      const isWhQuestion = /^(?:why|what|where|when|who|which|how|whose|whom)\s+(?:do|does|did|is|are|was|were|can|could|would|should|will|have|has|had)\b/i.test(content);
      // Auxiliary inversion: Do you think..., Is it true..., Have you ever...
      const isAuxQuestion = /^(?:do|does|did|is|are|was|were|have|has|had|can|could|would|should|will|may|might|must)\s+(?:you|we|they|he|she|it|people|there|this|that|anyone|everyone|someone|anybody|everybody)\b/i.test(content);
      // Question tag at the end: ..., isn't it? / ..., don't you think?
      const isTagQuestion = /,\s*(?:isn't it|don't you think|right|aren't they|doesn't it)\s*$/i.test(content);

      // Exclamation detection:
      // That's amazing! / What a wonderful experience! / How fantastic! / Wow! / Congratulations!
      const isExclamation = /^(?:that's|thats)\s+(?:amazing|awesome|incredible|wonderful|fantastic|unbelievable|great|brilliant)\b/i.test(content) ||
                            /^(?:what\s+an?\s+|how\s+)(?:amazing|awesome|incredible|wonderful|fantastic|beautiful|terrible|horrible|great|delightful|nice|lovely)\b/i.test(content) ||
                            /^(?:congratulations|wow|oh\s+my\s+god|my\s+goodness)\b/i.test(content);

      if (isWhQuestion || isAuxQuestion || isTagQuestion) {
        delim = '?';
      } else if (isExclamation) {
        delim = '!';
      } else if (!delim || delim === '') {
        delim = '.';
      }

      return content + delim;
    });

    text = formattedSentences.join(' ');
  }

  // 12. Final Capitalizations
  text = text.replace(/\b(i)\b/g, 'I');
  text = text.replace(/\bi'm\b/g, "I'm");
  text = text.replace(/\bi've\b/g, "I've");
  text = text.replace(/\bi'll\b/g, "I'll");
  text = text.replace(/\bi'd\b/g, "I'd");

  if (text.length > 0) {
    text = text.charAt(0).toUpperCase() + text.slice(1);
  }

  // 13. End with terminal punctuation if missing
  if (text.length > 0 && !/[.?!]$/.test(text)) {
    text += '.';
  }

  return text;
}

/* ------------------------------------------------------------------ */
/* Phase 3 & 4: Diagnostic Evaluator with Micro-Improvements          */
/* ------------------------------------------------------------------ */

export function evaluateDiagnosticSpokenTurn(
  questionObj: DiagnosticQuestion,
  spokenText: string,
  currentWorkingScore: number = 4.0,
  durationSec: number = 25
): DiagnosticAssessmentResult {
  const clean = spokenText.trim();
  const words = clean.split(/\s+/).filter(Boolean);
  const wordCount = words.length;

  // Run full local evaluation for Stage 2 corrections & criterion metrics
  const fullEval = evaluateSpokenTurnLocally(questionObj.question, clean, undefined, durationSec);

  // 1. What You Did Well (Positive psychological reinforcement)
  const whatYouDidWell: string[] = [];
  const whatYouDidWellSi: string[] = [];

  if (wordCount >= 10) {
    whatYouDidWell.push('You communicated a clear personal viewpoint without completely freezing.');
    whatYouDidWellSi.push('පැකිලීමකින් තොරව ඔබේ පෞද්ගලික අදහස පැහැදිලිව සන්නිවේදනය කරන ලදී.');
  }
  if (/\b(because|so|since|and|but)\b/i.test(clean)) {
    whatYouDidWell.push('Good attempt to connect your idea using linking words to give reasons.');
    whatYouDidWellSi.push('හේතු දැක්වීම සඳහා සන්ධි පද භාවිත කිරීමට උත්සාහ කිරීම අගය කළ යුතුය.');
  } else {
    whatYouDidWell.push('Your message is comprehensible, establishing an understandable starting baseline.');
    whatYouDidWellSi.push('මූලික අදහස තේරුම් ගත හැකි අයුරින් ප්‍රකාශ විය.');
  }

  // 2. High-Impact Issues (Select only 1 or 2 highest-impact to avoid overwhelming Band 4)
  const prioritizedIssues = fullEval.issues.slice(0, 2);

  // 3. Micro-Improvement Tasks (Actionable to-dos with clear decimal gains)
  const microTasks: MicroImprovementTask[] = [];

  const hasLinking = /\b(because|so|as|for example)\b/i.test(clean);
  if (!hasLinking || wordCount < 20) {
    microTasks.push({
      id: 'task-extend-reason',
      title: 'Extend your answer using the "because" rule',
      criterion: 'FC',
      targetDecimalBoost: 0.3,
      instruction: 'Do not stop after one sentence. Add "because" and give one clear everyday reason why.',
      instructionSi: 'එක් වාක්‍යයකින් නොනවතින්න. "because" යොදා එක් පැහැදිලි හේතුවක් දක්වන්න.',
      exampleBefore: 'I prefer study alone.',
      exampleAfter: 'I prefer studying alone because it is quiet and I can concentrate.'
    });
  }

  const hasPresentSlip = /\b(I am agree|people is|he don't|I am prefer)\b/i.test(clean);
  if (hasPresentSlip) {
    microTasks.push({
      id: 'task-active-verb',
      title: 'Drop "am" before active verbs',
      criterion: 'GRA',
      targetDecimalBoost: 0.3,
      instruction: 'In English, say "I prefer" or "I agree", never "I am prefer" or "I am agree".',
      instructionSi: '"I am prefer" නොකියා "I prefer" යයි පවසන්න.',
      exampleBefore: 'I am prefer study with people.',
      exampleAfter: 'I prefer studying with other people.'
    });
  } else if (prioritizedIssues.length > 0) {
    const firstIss = prioritizedIssues[0];
    microTasks.push({
      id: `task-${firstIss.id}`,
      title: `Fix ${firstIss.title}`,
      criterion: 'GRA',
      targetDecimalBoost: 0.25,
      instruction: firstIss.why,
      instructionSi: firstIss.whySi,
      exampleBefore: firstIss.original,
      exampleAfter: firstIss.corrected
    });
  }

  // Fallback micro-task if no grammar error was detected
  if (microTasks.length === 0) {
    microTasks.push({
      id: 'task-natural-opener',
      title: 'Use a conversational opener to start smoothly',
      criterion: 'FC',
      targetDecimalBoost: 0.25,
      instruction: 'Start your response with "Well, to be honest..." to sound natural and buy thinking time.',
      instructionSi: 'ස්වාභාවික ආරම්භයක් සඳහා "Well, to be honest..." යොදන්න.',
      exampleBefore: 'I prefer studying alone.',
      exampleAfter: 'Well, to be honest, I definitely prefer studying alone.'
    });
  }

  // 4. Calculate New Internal Working Decimal Score
  let boost = 0;
  if (wordCount >= 18) boost += 0.2;
  if (wordCount >= 30) boost += 0.1;
  if (hasLinking) boost += 0.2;
  if (prioritizedIssues.length === 0 && wordCount > 15) boost += 0.2;

  const newWorkingScore = Number((Math.min(7.5, Math.max(3.5, currentWorkingScore + boost))).toFixed(1));
  const officialBand = roundIeltsBand([
    fullEval.criteria[0].band,
    fullEval.criteria[1].band,
    fullEval.criteria[2].band,
    fullEval.criteria[3].band
  ]);

  // 5. Evidence Needed Before Estimating a Higher Band
  const evidenceNeededForHigherBand: string[] = [
    `Sentence Expansion: Deliver at least 2 complete connected sentences without pausing for more than 2 seconds.`,
    `Grammatical Consistency: Avoid mixing 'am + verb' and maintain singular/plural subject agreement.`,
    `Spoken Evidence: We must hear smooth speech rhythm without reciting memorised phrases.`
  ];
  const evidenceNeededForHigherBandSi: string[] = [
    `වාක්‍ය වර්ධනය: තත්පර 2කට වඩා නොනැවතී සම්බන්ධිත වාක්‍ය 2ක් සම්පූර්ණ කිරීම.`,
    `ව්‍යාකරණ නිරවද්‍යතාව: 'am + verb' වැරදි මඟහැර කර්තෘ-ක්‍රියා පද එකඟතාව පවත්වා ගැනීම.`,
    `ස්වාභාවික කථනය: කටපාඩම් නොකළ ස්වාභාවික කථන රිද්මයක් පෙන්වීම.`
  ];

  return {
    questionNumber: questionObj.number,
    totalQuestions: questionObj.total,
    question: questionObj.question,
    candidateAnswer: clean,
    workingDecimalScore: newWorkingScore,
    officialBandEstimate: Math.max(4.0, officialBand),
    criteria: fullEval.criteria,
    whatYouDidWell,
    whatYouDidWellSi,
    whatNeedsCorrection: prioritizedIssues,
    markedSpeech: fullEval.markedSpeech,
    steppingStoneModel: questionObj.sampleBand5Answer,
    band8StretchModel: questionObj.sampleBand8Answer,
    microTasks,
    evidenceNeededForHigherBand,
    evidenceNeededForHigherBandSi
  };
}


