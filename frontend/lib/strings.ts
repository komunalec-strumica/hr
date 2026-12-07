// Every label in the app, Macedonian first and English in parallel. Shared by
// server and client components. Keys are read with translate() or useT().

export type Lang = "mk" | "en"

export const LANG_COOKIE = "hr-lang"

export const STRINGS = {
  mk: {
    "app": {
      "title": "Човечки ресурси",
      "company": "ЈПКД Комуналец Струмица",
      "logout": "Одјава",
      "switchLang": "English",
      "noAccess": "Немате пристап до оваа апликација. Пристап дава управата.",
      "loading": "Вчитување..."
    },
    "attendance": {
      "title": "Работно време",
      "source": "Од Infogater и читачите",
      "dataUntil": "податоци до {{when}}",
      "noData": "нема увезени податоци",
      "loadError": "Податоците не се вчитаа: {{error}}",
      "tabs": {
        "day": "Ден",
        "month": "Месец",
        "flags": "Означени денови",
        "changes": "Промени"
      },
      "prevDay": "Претходен ден",
      "nextDay": "Следен ден",
      "lastDay": "Последен ден",
      "byDepartment": "По оддели",
      "allTogether": "Сите заедно",
      "employees": "Вработени",
      "prevMonth": "Претходен месец",
      "nextMonth": "Следен месец",
      "allDepartments": "Сите оддели",
      "noDepartment": "Без оддел",
      "searchName": "Барај по име...",
      "present": "Присутни",
      "stillIn": "во работа",
      "noOut": "Без излез",
      "absent": "Без отчитување",
      "absentHint": "Отчитувале во последните 30 дена, а овој ден не.",
      "absentUntil": "до {{time}}",
      "employee": "Вработен",
      "department": "Оддел",
      "in": "Влез",
      "out": "Излез",
      "hours": "Часови",
      "location": "Локација",
      "status": "Статус",
      "swipes": "Отчитувања",
      "date": "Датум",
      "days": "Денови",
      "daysHint": "Денови со барем едно отчитување",
      "worked": "Часови",
      "overtime": "Прекувремено",
      "night": "Ноќни",
      "weekend": "Викенд",
      "holiday": "Празник",
      "missingDays": "Без излез",
      "noSwipeDays": "Без отчитување",
      "noSwipeHint": "Работни денови без ниту едно отчитување, до денот пред увозот",
      "export": "Преземи Excel",
      "empty": "Нема отчитувања за овој ден.",
      "emptyMonth": "Нема отчитувања за овој месец.",
      "noFlags": "Нема означени денови за овој месец.",
      "flags": {
        "missing": "Недостасува отчитување",
        "too_long": "Пар подолг од {{h}} ч, не е броен",
        "unknown_code": "Непознат код"
      },
      "allFlags": "Сите проблеми",
      "shift": "Смена",
      "persNo": "Лич. бр.",
      "removed": "Избришан во Infogater",
      "monthHint": "Часовите се само од парови влез–излез. Ден со само влез се брои во денови, без часови.",
      "notFound": "Вработениот не е најден.",
      "back": "Назад",
      "weekdays": [
        "Нед",
        "Пон",
        "Вто",
        "Сре",
        "Чет",
        "Пет",
        "Саб"
      ],
      "months": [
        "Јануари",
        "Февруари",
        "Март",
        "Април",
        "Мај",
        "Јуни",
        "Јули",
        "Август",
        "Септември",
        "Октомври",
        "Ноември",
        "Декември"
      ],
      "people": "{{count}} вработени",
      "loading": "Се пресметува...",
      "rounded": "заокружено",
      "officialExit": "службен излез",
      "exportFailed": "Преземањето не успеа: {{error}}",
      "origin": {
        "typed": "Внесено рачно во Infogater, не е од читач",
        "pending": "Од читачот, Infogater уште не го презел"
      },
      "changes": {
        "hint": "Отчитувања што некој ги изменил, избришал или рачно внел во Infogater, и отчитувања од читачите што не стигнале во Infogater. Изменетите и избришаните се пронаоѓаат секоја ноќ, рачно внесените и тие што недостасуваат по секое преземање од читачите; датумот е кога промената е пронајдена, не кога е направена.",
        "empty": "Нема пронајдени промени во овој месец.",
        "all": "Сите промени",
        "found": "Пронајдено",
        "swipe": "Отчитување",
        "change": "Промена",
        "kind": {
          "changed": "Изменето",
          "deleted": "Избришано во Infogater",
          "restored": "Вратено во Infogater",
          "added": "Внесено рачно во Infogater",
          "missing": "Од читач, го нема во Infogater"
        },
        "field": {
          "employee_id": "Вработен",
          "swiped_at": "Време",
          "code": "Код",
          "reader_id": "Локација",
          "card_no": "Картичка",
          "note": "Забелешка",
          "link_id": "LinkID"
        }
      }
    }
  },
  en: {
    "app": {
      "title": "Human resources",
      "company": "Komunalec Strumica",
      "logout": "Sign out",
      "switchLang": "Македонски",
      "noAccess": "You don't have access to this application. Management grants access.",
      "loading": "Loading..."
    },
    "attendance": {
      "title": "Working time",
      "source": "From Infogater and the card readers",
      "dataUntil": "data up to {{when}}",
      "noData": "no data imported",
      "loadError": "The data didn't load: {{error}}",
      "tabs": {
        "day": "Day",
        "month": "Month",
        "flags": "Flagged days",
        "changes": "Changes"
      },
      "prevDay": "Previous day",
      "nextDay": "Next day",
      "lastDay": "Latest day",
      "byDepartment": "By department",
      "allTogether": "All together",
      "employees": "Employees",
      "prevMonth": "Previous month",
      "nextMonth": "Next month",
      "allDepartments": "All departments",
      "noDepartment": "No department",
      "searchName": "Search by name...",
      "present": "Present",
      "stillIn": "at work",
      "noOut": "No exit",
      "absent": "No swipe",
      "absentHint": "Swiped in the last 30 days, but not on this day.",
      "absentUntil": "until {{time}}",
      "employee": "Employee",
      "department": "Department",
      "in": "In",
      "out": "Out",
      "hours": "Hours",
      "location": "Location",
      "status": "Status",
      "swipes": "Swipes",
      "date": "Date",
      "days": "Days",
      "daysHint": "Days with at least one swipe",
      "worked": "Hours",
      "overtime": "Overtime",
      "night": "Night",
      "weekend": "Weekend",
      "holiday": "Holiday",
      "missingDays": "No exit",
      "noSwipeDays": "No swipe",
      "noSwipeHint": "Workdays with no swipe at all, up to the day before the import",
      "export": "Download Excel",
      "empty": "No swipes on this day.",
      "emptyMonth": "No swipes in this month.",
      "noFlags": "No flagged days in this month.",
      "flags": {
        "missing": "Missing swipe",
        "too_long": "Pair longer than {{h}} h, not counted",
        "unknown_code": "Unknown code"
      },
      "allFlags": "All problems",
      "shift": "Shift",
      "persNo": "Pers. no.",
      "removed": "Deleted in Infogater",
      "monthHint": "Hours come only from in–out pairs. A day with only an arrival counts as a day, with no hours.",
      "notFound": "Employee not found.",
      "back": "Back",
      "weekdays": [
        "Sun",
        "Mon",
        "Tue",
        "Wed",
        "Thu",
        "Fri",
        "Sat"
      ],
      "months": [
        "January",
        "February",
        "March",
        "April",
        "May",
        "June",
        "July",
        "August",
        "September",
        "October",
        "November",
        "December"
      ],
      "people": "{{count}} employees",
      "loading": "Calculating...",
      "rounded": "rounded",
      "officialExit": "official exit",
      "exportFailed": "The download failed: {{error}}",
      "origin": {
        "typed": "Typed into Infogater, not from a reader",
        "pending": "On the reader, not yet downloaded by Infogater"
      },
      "changes": {
        "hint": "Swipes someone edited, deleted or typed into Infogater, and reader swipes that never reached Infogater. Edits and deletions are found every night, typed and missing swipes after each download from the readers; the date is when the change was found, not when it was made.",
        "empty": "No changes found in this month.",
        "all": "All changes",
        "found": "Found",
        "swipe": "Swipe",
        "change": "Change",
        "kind": {
          "changed": "Edited",
          "deleted": "Deleted in Infogater",
          "restored": "Restored in Infogater",
          "added": "Typed into Infogater",
          "missing": "On a reader, not in Infogater"
        },
        "field": {
          "employee_id": "Employee",
          "swiped_at": "Time",
          "code": "Code",
          "reader_id": "Location",
          "card_no": "Card",
          "note": "Note",
          "link_id": "LinkID"
        }
      }
    }
  },
} as const

function lookup(lang: Lang, key: string): unknown {
  let node: unknown = STRINGS[lang]
  for (const part of key.split(".")) {
    if (node && typeof node === "object" && part in node) node = (node as Record<string, unknown>)[part]
    else return undefined
  }
  return node
}

/** A label, with {{name}} filled from vars. Falls back to Macedonian, then to the key. */
export function translate(lang: Lang, key: string, vars?: Record<string, string | number>): string {
  const raw = lookup(lang, key) ?? lookup("mk", key)
  if (typeof raw !== "string") return key
  return vars ? raw.replace(/\{\{(\w+)\}\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : raw
}

/** A list label, such as weekday names. */
export function translateList(lang: Lang, key: string): string[] {
  const raw = lookup(lang, key) ?? lookup("mk", key)
  return Array.isArray(raw) ? (raw as string[]) : []
}
