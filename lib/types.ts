export type Point = { id: string; text: string; source: string };
export type Topic = { title: string; body: string; points: Point[] };
export type Question = {
  topic: string;
  question: string;
  options: string[];
  answer_index: number;
  explanation: string;
  source: string;
};
export type StudySet = {
  title: string;
  mode: 'ai' | 'basic';
  notice: string | null;
  topics: Topic[];
  questions: Question[];
};
export type StudyDocument = { id: string; subject: string; title: string; study: StudySet };
/** One entry of public/library/index.json. */
export type LibraryEntry = { id: string; subject: string; title: string; sections: number; points: string[] };
/** A document an owner added from the app. */
export type Visibility = 'everyone' | 'members';
export type AddedEntry = LibraryEntry & { visibility: Visibility };
export type Mark = 'learnt' | 'focus';
export type Marks = Record<string, Mark>;
