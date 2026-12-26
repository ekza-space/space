import {changeLanguage, language, languages, type Language} from "./index";
import "./picker.css";

export function LanguagePicker(){
  const label={en:"Language",zh:"语言",ru:"Язык"}[language];
  return <label className="ek-language" title={label}>
    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
      <circle cx="12" cy="12" r="9.5"/><ellipse cx="12" cy="12" rx="4" ry="9.5"/><path d="M3 9h18M3 15h18"/>
    </svg>
    <span aria-hidden="true">{{en:"EN",zh:"中文",ru:"RU"}[language]}</span>
    <select aria-label={label} value={language} onKeyDown={e=>e.stopPropagation()} onChange={e=>changeLanguage(e.target.value as Language)}>
      {Object.entries(languages).map(([id,name])=><option key={id} lang={id} value={id}>{name}</option>)}
    </select>
  </label>;
}
