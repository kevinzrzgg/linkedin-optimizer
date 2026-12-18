// The words the site's own code writes, in every language the site serves.
import type { SiteLocale } from "./site-config";

export type UiStrings = {
  exampleCredit: string;
  creditLicence: string;
  comingSoon: string;
  closingTitle: string;
  closingLabel: string;
  invalidEmail: string;
  messageTooShort: string; nameLabel: string; emailLabel: string; messageLabel: string; send: string; sending: string; sent: string; failed: string; rateLimited: string;
  toolLabel: string;
  profileLabel: string;
  profilePlaceholder: string;
  profileHint: string;
  jobLabel: string;
  jobPlaceholder: string;
  run: string;
  runWorking: string;
  notReady: string;
  scoreOutOf: string; countLine: string; chipFound: string; chipMissing: string;
  addProfile: string;
  addJob: string;
  emptyResult: string;
  working: string;
  scoreSuffix: string;
  keywordsTitle: string;
  keywordsLead: string;
  matched: string;
  missing: string;
  noKeywords: string;
  noKeywordsJob: string;
  jobTooShort: string;
  editsTitle: string;
  firstEdit: string;
  copy: string;
  copied: string;
  copyFailed: string;
  trySample: string;
  clear: string;
  scoreAria: string;
  bandStrong: string; bandClose: string; bandThin: string;
  secHeadline: string; secSummary: string; secExperience: string; secSkills: string;
  menuLabel: string;
  closeMenu: string;
  skip: string;
  footerNav: string;
  footerLegal: string;
  footerContact: string;
  footerNote: string;
};

const en: UiStrings = {
  exampleCredit: "Example: the “Senior Operations Manager” profile and job post, a fictional sample written for this site by Linkedin Optimizer, licence",
  creditLicence: "CC0 1.0",
  comingSoon: "Coming soon",
  closingTitle: "Check your profile",
  closingLabel: "Score my profile",
  nameLabel: "Your name",
  emailLabel: "Email for the reply",
  messageLabel: "Your message",
  send: "Send message",
  sending: "Sending…",
  sent: "Your message is stored. We reply to your email.",
  failed: "The message could not be sent. Please try again.",
  invalidEmail: "Enter an email address we can reply to.",
  messageTooShort: "Write a message of at least 10 characters.",
  rateLimited: "Too many messages. Try again in an hour.",
  toolLabel: "Profile scorer",
  profileLabel: "Your LinkedIn profile",
  profilePlaceholder: "Paste your headline, summary, experience and skills",
  profileHint: "Headline, summary, experience and skills, in that order. Stays in this tab.",
  jobLabel: "Job description",
  jobPlaceholder: "Paste the posting you are applying to",
  run: "Score my profile",
  runWorking: "Scoring your profile",
  notReady: "Paste both to score.",
  scoreOutOf: "out of 100", countLine: "{matched} of {total} keywords from this job are in your profile.",
  chipFound: "in your profile", chipMissing: "missing",
  addProfile: "Add your profile",
  addJob: "Add a job description",
  emptyResult: "Your score and the missing keywords appear here.",
  working: "Reading the job for keywords, then your profile",
  scoreSuffix: "out of 100 for this job",
  keywordsTitle: "Words this job asks for",
  keywordsLead: "Green is in your profile. Darker chips are what it lacks.",
  matched: "In your profile",
  missing: "Missing from your profile",
  noKeywords: "No job keywords found. Paste the full posting, including the requirements.",
  noKeywordsJob: "No job keywords found",
  jobTooShort: "The job description is too short. Paste the full posting.",
  editsTitle: "First edits",
  firstEdit: "First edit:",
  copy: "Copy",
  copied: "Copied",
  copyFailed: "Copy failed. Select the text and copy it.",
  trySample: "Fill with an example",
  clear: "Clear",
  scoreAria: "Profile score",
  bandStrong: "A strong match for this job",
  bandClose: "Close: a few edits would lift it",
  bandThin: "A thin match: add the job's words",
  secHeadline: "Headline", secSummary: "Summary", secExperience: "Experience", secSkills: "Skills",
  menuLabel: "Menu",
  closeMenu: "Close menu",
  skip: "Skip to content",
  footerNav: "Site",
  footerLegal: "Legal",
  footerContact: "Contact",
  footerNote: "Scores are computed in your browser. Nothing you paste is uploaded.",
};

export function uiStringsFor(language?: SiteLocale | string): UiStrings {
  return en;
}
