export interface Link { text: string; url: string }
export interface Education { id: string; school: string; location: string; degree: string; dates: string; include: boolean }
export interface SkillRow { id: string; label: string; items: string; include: boolean }
export interface Experience { id: string; role: string; dates: string; organization: string; location: string; bullets: string[]; include: boolean }
export interface Project { id: string; name: string; tech: string; bullets: string[]; include: boolean }
export interface SectionTitles { summary: string; education: string; skills: string; experience: string; projects: string; awards: string }

export interface ResumeContent {
  name: string;
  links: Link[];
  titles: SectionTitles;
  summary: string;
  education: Education[];
  skills: SkillRow[];
  experience: Experience[];
  projects: Project[];
  awards: string[];
}

export interface ResumeSummary { id: number; label: string; created_at: string; updated_at: string | null; has_pdf: boolean }
export interface ResumeOut extends ResumeSummary { content: ResumeContent }

export const newId = () => crypto.randomUUID().replaceAll("-", "").slice(0, 12);
