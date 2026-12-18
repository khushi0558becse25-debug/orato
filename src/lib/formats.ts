export interface PracticeFormat {
  name: string;
  icon: string;
  desc: string;
  focus: string[];
  topics: string[];
  prep: number;
  limit: number;
  how: string;
}

export const FORMATS: PracticeFormat[] = [
  {
    name: "Speech",
    icon: "♩",
    desc: "Build clarity, structure and confident delivery.",
    focus: ["Structure", "Clarity", "Pace", "Voice delivery", "Filler control"],
    topics: [
      "The Future of Education",
      "Technology Making Us Better?",
      "A World Without Social Media",
      "Why Communication Matters",
    ],
    prep: 60,
    limit: 180,
    how: "Deliver a structured talk: open with a hook, make two or three clear points with examples, close with a memorable takeaway.",
  },
  {
    name: "Debate",
    icon: "⚔",
    desc: "Build stronger arguments, rebuttals and persuasion.",
    focus: ["Argumentation", "Relevance", "Counterarguments", "Persuasiveness", "Delivery"],
    topics: [
      "Should AI Replace Traditional Exams?",
      "Should College Attendance Be Mandatory?",
      "Should Social Media Be Regulated?",
      "Remote Learning vs Classroom Learning",
    ],
    prep: 60,
    limit: 120,
    how: "Take a clear side, give your strongest two arguments with evidence, and pre-empt one counter-argument.",
  },
  {
    name: "Cross-Examination",
    icon: "✦",
    desc: "Ask sharper questions and respond under pressure.",
    focus: ["Question quality", "Logic", "Listening", "Follow-ups", "Composure"],
    topics: [
      "AI in Education",
      "Social Media Regulation",
      "Climate Responsibility",
      "College Attendance",
    ],
    prep: 30,
    limit: 90,
    how: "Speak as the questioner and responder: ask pointed, logical questions and answer them under pressure, staying composed.",
  },
  {
    name: "Quiz",
    icon: "?",
    desc: "Answer timed questions clearly and explain your reasoning.",
    focus: ["Accuracy", "Explanation", "Response time", "Clarity", "Confidence"],
    topics: ["General Knowledge", "Technology & AI", "Current Affairs", "Communication Skills"],
    prep: 0,
    limit: 60,
    how: "Answer the question directly first, then explain your reasoning in a sentence or two.",
  },
  {
    name: "Poetry",
    icon: "✧",
    desc: "Improve expression, rhythm, pacing and modulation.",
    focus: ["Expression", "Rhythm", "Pacing", "Voice modulation", "Pauses"],
    topics: ["Hope", "Freedom", "Change", "Ode to Ordinary Things"],
    prep: 60,
    limit: 120,
    how: "Recite or perform a poem (your own or one you know) with deliberate rhythm, pauses and variation in emphasis. Say the poem aloud so it can be transcribed.",
  },
  {
    name: "Prose",
    icon: "▤",
    desc: "Practice narration, storytelling and expressive reading.",
    focus: ["Narration", "Story flow", "Pacing", "Clarity", "Expression"],
    topics: [
      "A Lesson I Learned",
      "The Unexpected Journey",
      "A Day That Changed Everything",
      "The Last Train Home",
    ],
    prep: 60,
    limit: 180,
    how: "Narrate a story or passage with a clear beginning, middle and end. Keep a steady flow and vivid detail.",
  },
  {
    name: "Impromptu",
    icon: "◷",
    desc: "Think quickly and speak naturally with little preparation.",
    focus: ["Fluency", "Structure", "Filler control", "Pace", "Vocabulary"],
    topics: [
      "One Thing I Would Change",
      "Is Failure Necessary?",
      "My Ideal Future",
      "A Random Object",
    ],
    prep: 15,
    limit: 90,
    how: "You get a few seconds only. State your point immediately, support it with one example, and close cleanly.",
  },
  {
    name: "Interview",
    icon: "▣",
    desc: "Give concise, structured answers to interview questions.",
    focus: ["Answer structure", "Relevance", "Conciseness", "Vocabulary", "Delivery"],
    topics: [
      "Tell Me About Yourself",
      "A Challenge You Overcame",
      "Why Should We Choose You?",
      "Describe a Team Conflict",
    ],
    prep: 30,
    limit: 120,
    how: "Answer as in a real interview: concise, structured (e.g. situation, action, result) and relevant to the role.",
  },
  {
    name: "Acting",
    icon: "🎭",
    desc: "Work on expression, voice, movement and character delivery.",
    focus: ["Facial expression", "Voice", "Gesture", "Movement", "Pacing"],
    topics: [
      "The Difficult Goodbye",
      "A Secret Revealed",
      "The Angry Customer",
      "The Nervous Candidate",
    ],
    prep: 60,
    limit: 120,
    how: "Perform the scene in character, speaking the lines you invent aloud. Only your words and timing are analysed; expression and movement are not measured.",
  },
  {
    name: "Freestyle",
    icon: "≈",
    desc: "Speak naturally without a prepared script.",
    focus: ["Natural fluency", "Filler control", "Pace", "Vocabulary", "Posture"],
    topics: [
      "A Place I Love",
      "Something I Could Talk About Forever",
      "Convince Me to Try It",
      "Random Object Challenge",
    ],
    prep: 0,
    limit: 120,
    how: "Speak naturally about the topic with no script. Aim for a clear thread rather than rambling.",
  },
  {
    name: "Own Topic",
    icon: "✎",
    desc: "Choose your own topic, style and performance settings.",
    focus: ["Your selected goals", "Clarity", "Structure", "Delivery", "Natural speaking"],
    topics: ["Enter your own topic below"],
    prep: 30,
    limit: 180,
    how: "Choose any topic and speak on it. Type your topic below so the feedback can judge relevance.",
  },
];

export const getFormat = (name: string) => FORMATS.find((f) => f.name === name);
