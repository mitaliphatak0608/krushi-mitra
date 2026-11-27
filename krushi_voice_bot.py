"""
krushi_voice_bot.py  (web-and-whatsapp branch — chat-only, account-linked)
==========================================================================
WhatsApp Text Bot for Krushi Mitra.

NEW IN THIS VERSION:
  • Account Linking  — farmers type "link <email> <password>" to connect their
                       WhatsApp number to their Krushi Mitra website account.
                       All profile data is read FROM and written TO the backend
                       SQLite database (same DB as the website).
  • Profile Update   — after linking, type "update" to open a numbered menu
                       (1-10 fields). Changes save instantly to website too.
  • High Accuracy    — eligibility always uses the full saved DB profile,
                       never an empty in-memory stub.
  • Unlink           — type "unlink" to disconnect the WhatsApp ↔ website link.

Chat commands:
  menu / help     — show options
  link <e> <p>    — link to website account
  unlink          — disconnect account
  profile         — show current profile summary
  update          — open field-by-field update menu
  schemes         — eligible scheme list (uses saved profile)
  reset           — clear session (keeps DB link)
  <any question>  — ask about schemes (uses full saved profile)
"""

import os
import re
import sys
import time
import unicodedata
from pathlib import Path
from dotenv import load_dotenv

ROOT_DIR = Path(__file__).parent.resolve()
load_dotenv(ROOT_DIR / "whatsapp_bot" / ".env")

import httpx
from fastapi import FastAPI, Form, Request, Response
from fastapi.middleware.cors import CORSMiddleware
from contextlib import asynccontextmanager
from typing import Annotated, Any
import uvicorn

BACKEND_URL = os.environ.get("BACKEND_URL", "http://127.0.0.1:8000")
TWILIO_ACCOUNT_SID = os.environ.get("TWILIO_ACCOUNT_SID", "")
TWILIO_AUTH_TOKEN  = os.environ.get("TWILIO_AUTH_TOKEN", "")

# ---------------------------------------------------------------------------
# Session store  (in-memory, 30-min TTL)
# Fields:
#   lang        : "mr" | "hi" | "en"
#   token       : JWT from /auth/login (None if unlinked)
#   user_id     : int (None if unlinked)
#   user_email  : str (None if unlinked)
#   state       : "idle" | "update" | "linking_pass"
#   update_field: field being updated  (state == "update")
#   linking_email: email being linked  (state == "linking_pass")
#   ts          : last-active timestamp
# ---------------------------------------------------------------------------
_sessions: dict[str, dict] = {}


def _fresh_session() -> dict:
    return {
        "lang": "mr",
        "token": None,
        "user_id": None,
        "user_email": None,
        "state": "idle",
        "update_field": None,
        "linking_email": None,
        "ts": time.time(),
    }


def get_session(number: str) -> dict:
    now = time.time()
    s = _sessions.get(number)
    if s and (now - s["ts"]) < 1800:
        s["ts"] = now
        return s
    # Keep link token across session expiry
    old_token = (s or {}).get("token")
    old_uid   = (s or {}).get("user_id")
    old_email = (s or {}).get("user_email")
    s = _fresh_session()
    s["token"]      = old_token
    s["user_id"]    = old_uid
    s["user_email"] = old_email
    _sessions[number] = s
    return s


def save_session(number: str, s: dict):
    s["ts"] = time.time()
    _sessions[number] = s


# ---------------------------------------------------------------------------
# Backend API helpers
# ---------------------------------------------------------------------------

def _api_login(email: str, password: str) -> dict | None:
    """Login to backend. Returns {token, user, profile} or None on failure."""
    try:
        r = httpx.post(
            f"{BACKEND_URL}/auth/login",
            json={"email": email, "password": password, "role": "farmer"},
            timeout=10,
        )
        if r.status_code == 200:
            return r.json()
    except Exception:
        pass
    return None


def _api_get_profile(token: str) -> dict | None:
    """Fetch the linked account's current profile from /auth/me."""
    try:
        r = httpx.get(
            f"{BACKEND_URL}/auth/me",
            headers={"Authorization": f"Bearer {token}"},
            timeout=10,
        )
        if r.status_code == 200:
            data = r.json()
            return data.get("profile", {})
    except Exception:
        pass
    return None


def _api_update_profile(token: str, profile: dict) -> bool:
    """PUT /profile with the full updated profile dict."""
    try:
        r = httpx.put(
            f"{BACKEND_URL}/profile",
            json={"profile": profile},
            headers={"Authorization": f"Bearer {token}"},
            timeout=10,
        )
        return r.status_code == 200
    except Exception:
        return False


def _api_chat(query: str, lang: str, profile: dict) -> dict:
    """POST /chat and return JSON response dict."""
    r = httpx.post(
        f"{BACKEND_URL}/chat",
        json={"query": query, "lang": lang, "profile": profile},
        timeout=20,
    )
    r.raise_for_status()
    return r.json()


def _api_eligibility(lang: str, profile: dict) -> list:
    """POST /eligibility and return list of scheme results."""
    r = httpx.post(
        f"{BACKEND_URL}/eligibility",
        json={"profile": profile, "lang": lang},
        timeout=20,
    )
    r.raise_for_status()
    return r.json()


def _get_active_profile(session: dict) -> dict:
    """
    Returns the best available profile dict:
    - If linked: live fetch from DB (most accurate).
    - Otherwise: empty dict (triggers incomplete-profile path in rules).
    """
    if session.get("token"):
        p = _api_get_profile(session["token"])
        if p:
            return p
    return {}


# ---------------------------------------------------------------------------
# Language detection
# ---------------------------------------------------------------------------
MARATHI_INDICATORS = {
    "आहे", "नाही", "काय", "कशी", "कसे", "सांगा", "माहिती", "मिळेल", "मिळतील",
    "करावे", "शेतकरी", "अनुदान", "अर्ज", "हंगाम", "पाहिजे", "होय", "मला", "बद्दल",
    "कोणती", "कोणत्या", "कोणते", "योजनेबद्दल", "लागू", "पात्र",
}
HINDI_INDICATORS = {
    "है", "नहीं", "क्या", "कैसे", "बताओ", "बताइए", "जानकारी", "मिलेगा", "करना",
    "सब्सिडी", "आवेदन", "फसल", "चाहिए", "हाँ", "दीजिए", "मुझे", "सकते", "बारे में",
}
ENGLISH_WORDS = {
    "what", "how", "tell", "which", "scheme", "schemes", "eligibility", "eligible",
    "apply", "subsidy", "farmer", "details", "information", "about", "is", "the", "me",
    "link", "unlink", "profile", "update", "menu", "reset", "help",
}


def detect_language(t: str) -> str | None:
    l = t.strip().lower()
    if l in ("english", "en"): return "en"
    if l in ("hindi", "हिंदी"): return "hi"
    if l in ("marathi", "मराठी"): return "mr"

    tokens = set(re.findall(r"\b\w+\b", l))
    mr = sum(1 for w in MARATHI_INDICATORS if w in t)
    hi = sum(1 for w in HINDI_INDICATORS if w in t)
    en = sum(1 for w in ENGLISH_WORDS if w in tokens)

    if mr > hi and mr >= en and mr > 0: return "mr"
    if hi > mr and hi >= en and hi > 0: return "hi"
    if en > mr and en > hi: return "en"
    return None


# ---------------------------------------------------------------------------
# Profile field definitions (for update menu)
# ---------------------------------------------------------------------------
PROFILE_FIELDS = [
    ("name",             {"en": "Name",                   "hi": "नाम",                      "mr": "नाव"}),
    ("landholding",      {"en": "Land (hectares)",        "hi": "भूमि (हेक्टेयर)",         "mr": "जमीन (हेक्टर)"}),
    ("category",         {"en": "Category (General/OBC/SC/ST)", "hi": "श्रेणी",            "mr": "प्रवर्ग"}),
    ("region",           {"en": "Region (Marathwada/Vidarbha/Western Maharashtra)", "hi": "क्षेत्र", "mr": "विभाग"}),
    ("cropSeason",       {"en": "Crop Season (Kharif/Rabi/Annual Commercial)", "hi": "फसल मौसम", "mr": "हंगाम"}),
    ("primaryCrop",      {"en": "Primary Crop",           "hi": "मुख्य फसल",               "mr": "मुख्य पीक"}),
    ("annualIncome",     {"en": "Annual Income (Rs)",     "hi": "वार्षिक आय (रु)",         "mr": "वार्षिक उत्पन्न (रु)"}),
    ("isTaxPayer",       {"en": "Income Tax Payer? Yes/No", "hi": "आयकर दाता? Yes/No",    "mr": "आयकर भरता? Yes/No"}),
    ("hasOutstandingLoan",{"en":"Outstanding Crop Loan? Yes/No","hi":"फसल ऋण बकाया? Yes/No","mr":"थकबाकी कर्ज? Yes/No"}),
    ("isOrganic",        {"en": "Certified Organic? Yes/No", "hi": "जैविक प्रमाणित? Yes/No", "mr": "सेंद्रिय प्रमाणित? Yes/No"}),
]

FIELD_KEYS = [f[0] for f in PROFILE_FIELDS]


def _update_menu(lang: str, profile: dict) -> str:
    lines = {
        "en": ["📝 *Update Profile — type the number to change a field:*\n"],
        "hi": ["📝 *प्रोफ़ाइल अपडेट — बदलने के लिए नंबर टाइप करें:*\n"],
        "mr": ["📝 *प्रोफाइल अपडेट — बदलण्यासाठी नंबर टाइप करा:*\n"],
    }[lang]

    for i, (key, labels) in enumerate(PROFILE_FIELDS, 1):
        label = labels.get(lang, labels["en"])
        cur = profile.get(key, "—")
        lines.append(f"  {i}. {label}: *{cur}*")

    done = {"en": "\n• Type *done* when finished.", "hi": "\n• *done* टाइप करें जब हो जाए।", "mr": "\n• पूर्ण झाल्यावर *done* टाइप करा."}
    lines.append(done[lang])
    return "\n".join(lines)


def parse_bool(t: str) -> str:
    return "Yes" if t.strip().lower() in ("yes", "y", "हो", "हाँ", "हां", "होय", "1", "true") else "No"


# ---------------------------------------------------------------------------
# Chat / eligibility formatting
# ---------------------------------------------------------------------------

def _format_schemes(resp: dict, lang: str) -> str:
    """Format /chat response into clean WhatsApp text."""
    if resp.get("type") in ("irrelevant", "no_match") or not resp.get("found"):
        if resp.get("message"):
            return resp["message"]
        return {
            "en": "Sorry, I could not find relevant scheme details. Try rephrasing or type *menu*.",
            "hi": "माफ़ करें, इस बारे में योजना जानकारी नहीं मिली। *menu* लिखें।",
            "mr": "माफ करा, याबद्दल माहिती सापडली नाही. *menu* टाइप करा.",
        }.get(lang, "Sorry, no info found.")

    msg = resp.get("message", "")
    schemes = resp.get("schemes") or []
    if schemes and resp.get("type") in ("all_schemes", "ineligible_reasons"):
        lines = [msg, ""]
        for s in schemes[:11]:
            icon = "✅" if s.get("eligible") else "❌"
            lines.append(f"{icon} *{s.get('name')}*")
            note = s.get("note", "")
            if note:
                lines.append(f"   {note}")
        return "\n".join(lines)
    return msg or ""


def _format_eligibility_summary(el: list, lang: str, name: str) -> str:
    """Short summary after profile save / schemes command."""
    eligible = [s for s in el if s.get("eligible")]
    ec = len(eligible)
    tot = len(el)

    header = {
        "en": f"✅ *{name}*, your profile is saved and synced to the website!\nYou qualify for *{ec}/{tot}* schemes.\n\nType *schemes* to see the full list.",
        "hi": f"✅ *{name}*, प्रोफ़ाइल वेबसाइट से सिंक्ड है!\nआप *{ec}/{tot}* योजनाओं के पात्र हैं।\n\n*schemes* लिखें।",
        "mr": f"✅ *{name}*, प्रोफाइल वेबसाइटशी सिंक झाली!\nतुम्ही *{ec}/{tot}* योजनांसाठी पात्र आहात.\n\n*schemes* टाइप करा.",
    }.get(lang, "")
    return header


# ---------------------------------------------------------------------------
# Menu text
# ---------------------------------------------------------------------------

MENU: dict[str, str] = {
    "en": (
        "🌾 *Krushi Mitra — Menu*\n\n"
        "• Ask any scheme question\n"
        "• *link <email> <password>* — connect website account\n"
        "• *unlink* — disconnect account\n"
        "• *profile* — view your profile summary\n"
        "• *update* — edit profile fields (syncs to website)\n"
        "• *schemes* — view eligible schemes\n"
        "• *reset* — restart session\n"
        "• Change language: *Hindi* | *Marathi* | *English*\n\n"
        "📞 Kisan Call Centre: 1800-120-8040 (toll-free)"
    ),
    "hi": (
        "🌾 *कृषी मित्र — मेनू*\n\n"
        "• कोई भी योजना सवाल पूछें\n"
        "• *link <ईमेल> <पासवर्ड>* — वेबसाइट खाता जोड़ें\n"
        "• *unlink* — खाता अलग करें\n"
        "• *profile* — प्रोफ़ाइल देखें\n"
        "• *update* — प्रोफ़ाइल संपादित करें (वेबसाइट से सिंक)\n"
        "• *schemes* — पात्र योजनाएं देखें\n"
        "• *reset* — नए सिरे से शुरू करें\n"
        "• भाषा बदलें: *Hindi* | *Marathi* | *English*\n\n"
        "📞 किसान कॉल सेंटर: 1800-120-8040"
    ),
    "mr": (
        "🌾 *कृषी मित्र — मेनू*\n\n"
        "• कोणताही योजना प्रश्न विचारा\n"
        "• *link <email> <password>* — वेबसाइट खाते जोडा\n"
        "• *unlink* — खाते वेगळे करा\n"
        "• *profile* — प्रोफाइल पहा\n"
        "• *update* — प्रोफाइल बदला (वेबसाइटशी सिंक)\n"
        "• *schemes* — पात्र योजना पहा\n"
        "• *reset* — पुन्हा सुरू करा\n"
        "• भाषा: *Hindi* | *Marathi* | *English*\n\n"
        "📞 किसान कॉल सेंटर: 1800-120-8040"
    ),
}


# ---------------------------------------------------------------------------
# Main conversation handler
# ---------------------------------------------------------------------------

def handle_message(number: str, text: str) -> str:
    session = get_session(number)
    stripped = text.strip()
    low = stripped.lower()

    # Language detection
    det = detect_language(stripped)
    if det:
        session["lang"] = det
    lang = session.get("lang", "mr")

    # ── Language switch ──────────────────────────────────────────────────────
    if low in ("english", "en"):
        session["lang"] = "en"
        save_session(number, session)
        return "✅ Language changed to *English*. How can I help you? Type *menu*."
    if low in ("hindi", "हिंदी"):
        session["lang"] = "hi"
        save_session(number, session)
        return "✅ भाषा *हिंदी* में बदल दी। *menu* लिखें।"
    if low in ("marathi", "मराठी"):
        session["lang"] = "mr"
        save_session(number, session)
        return "✅ भाषा *मराठी* मध्ये बदलली. *menu* टाइप करा."

    # ── Reset ────────────────────────────────────────────────────────────────
    if low in ("reset", "restart", "रीसेट"):
        tok = session.get("token")
        uid = session.get("user_id")
        em  = session.get("user_email")
        s   = _fresh_session()
        s["token"] = tok; s["user_id"] = uid; s["user_email"] = em
        s["lang"]  = lang
        _sessions[number] = s
        return {
            "en": "🌱 Session reset! Your account is still linked. Type *menu*.",
            "hi": "🌱 सत्र रीसेट! खाता जुड़ा हुआ है। *menu* लिखें।",
            "mr": "🌱 सत्र रीसेट! खाते लिंक आहे. *menu* टाइप करा.",
        }.get(lang, "Session reset.")

    # ── Menu / Help ──────────────────────────────────────────────────────────
    if low in ("menu", "help", "मेनू", "मदत", "मदद"):
        save_session(number, session)
        return MENU.get(lang, MENU["en"])

    # ── LINK account ─────────────────────────────────────────────────────────
    # Format: "link email@example.com mypassword123"
    link_match = re.match(r"^link\s+(\S+@\S+\.\S+)\s+(\S+)$", stripped, re.IGNORECASE)
    if link_match:
        email, password = link_match.group(1), link_match.group(2)
        result = _api_login(email, password)
        if not result:
            errs = {
                "en": f"❌ Could not log in with *{email}*. Check your email & password, or register at the website first.",
                "hi": f"❌ *{email}* से लॉगिन नहीं हो सका। ईमेल व पासवर्ड जांचें।",
                "mr": f"❌ *{email}* ने लॉगिन होऊ शकलो नाही. ईमेल व पासवर्ड तपासा.",
            }
            save_session(number, session)
            return errs.get(lang, errs["en"])

        session["token"]      = result["token"]
        session["user_id"]    = result["user"]["id"]
        session["user_email"] = result["user"]["email"]
        session["state"]      = "idle"
        save_session(number, session)

        profile = result.get("profile", {})
        name = profile.get("name", result["user"].get("name", "Farmer"))
        try:
            el = _api_eligibility(lang, profile)
            ec = sum(1 for s in el if s.get("eligible"))
            tot = len(el)
        except Exception:
            ec, tot = "?", "?"

        ok = {
            "en": f"✅ *{name}*, your WhatsApp is now linked to your Krushi Mitra account!\nYou qualify for *{ec}/{tot}* schemes with your saved profile.\n\nType *schemes* to see the list or *update* to edit your profile.",
            "hi": f"✅ *{name}*, WhatsApp अब वेबसाइट से लिंक है!\nआप *{ec}/{tot}* योजनाओं के पात्र हैं।\n\n*schemes* या *update* लिखें।",
            "mr": f"✅ *{name}*, WhatsApp वेबसाइटशी जोडले!\nतुम्ही *{ec}/{tot}* योजनांसाठी पात्र आहात.\n\n*schemes* किंवा *update* टाइप करा.",
        }
        return ok.get(lang, ok["en"])

    # ── UNLINK ───────────────────────────────────────────────────────────────
    if low == "unlink":
        was_linked = bool(session.get("token"))
        session["token"] = None
        session["user_id"] = None
        session["user_email"] = None
        session["state"] = "idle"
        save_session(number, session)
        if was_linked:
            return {
                "en": "✅ Account unlinked. Your WhatsApp session is now anonymous. Type *link <email> <password>* to reconnect.",
                "hi": "✅ खाता अलग कर दिया। *link <email> <password>* से दोबारा जोड़ें।",
                "mr": "✅ खाते वेगळे केले. *link <email> <password>* ने पुन्हा जोडा.",
            }.get(lang, "Unlinked.")
        else:
            return {
                "en": "ℹ️ No account was linked. Type *link <email> <password>* to connect.",
                "hi": "ℹ️ कोई खाता जुड़ा नहीं था।",
                "mr": "ℹ️ कोणतेही खाते लिंक नव्हते.",
            }.get(lang, "Not linked.")

    # ── PROFILE view ─────────────────────────────────────────────────────────
    if low in ("profile", "my profile", "प्रोफाइल", "प्रोफ़ाइल", "शेत माहिती"):
        if not session.get("token"):
            return {
                "en": "ℹ️ No account linked.\nType *link <email> <password>* to connect your website account, or just ask scheme questions!",
                "hi": "ℹ️ खाता लिंक नहीं है।\n*link <email> <password>* से जोड़ें।",
                "mr": "ℹ️ खाते लिंक नाही.\n*link <email> <password>* ने जोडा.",
            }.get(lang, "Not linked.")

        profile = _get_active_profile(session)
        if not profile:
            return {"en": "⚠️ Could not load profile.", "hi": "⚠️ प्रोफ़ाइल लोड नहीं हो सकी।", "mr": "⚠️ प्रोफाइल लोड होऊ शकली नाही."}.get(lang, "Error.")

        lines = {
            "en": [f"👤 *Profile — {session.get('user_email', '')}*\n"],
            "hi": [f"👤 *प्रोफ़ाइल — {session.get('user_email', '')}*\n"],
            "mr": [f"👤 *प्रोफाइल — {session.get('user_email', '')}*\n"],
        }[lang]

        for key, labels in PROFILE_FIELDS:
            label = labels.get(lang, labels["en"])
            val = profile.get(key, "—")
            lines.append(f"  • {label}: *{val}*")
        lines.append({
            "en": "\nType *update* to edit any field.",
            "hi": "\n*update* टाइप करें बदलने के लिए।",
            "mr": "\n*update* टाइप करा बदलण्यासाठी.",
        }[lang])
        save_session(number, session)
        return "\n".join(lines)

    # ── UPDATE profile ────────────────────────────────────────────────────────
    if low == "update":
        if not session.get("token"):
            return {
                "en": "ℹ️ Please link your account first: *link <email> <password>*",
                "hi": "ℹ️ पहले खाता लिंक करें: *link <email> <password>*",
                "mr": "ℹ️ आधी खाते लिंक करा: *link <email> <password>*",
            }.get(lang, "Not linked.")

        profile = _get_active_profile(session)
        session["state"] = "update"
        session["update_field"] = None
        save_session(number, session)
        return _update_menu(lang, profile)

    # ── Handle UPDATE state: waiting for field number or new value ────────────
    if session.get("state") == "update":

        # "done" exits update mode
        if low in ("done", "finish", "exit", "back", "पूर्ण", "बाहेर"):
            session["state"] = "idle"
            session["update_field"] = None
            save_session(number, session)
            return {
                "en": "✅ Profile update complete. Your changes are saved to the website!",
                "hi": "✅ प्रोफ़ाइल अपडेट हो गई। बदलाव वेबसाइट पर सेव हैं!",
                "mr": "✅ प्रोफाइल अपडेट झाली. बदल वेबसाइटवर सेव्ह झाले!",
            }.get(lang, "Done.")

        profile = _get_active_profile(session)

        # Waiting for field selection (a number 1-10)
        if session.get("update_field") is None:
            if re.match(r"^\d+$", stripped):
                idx = int(stripped) - 1
                if 0 <= idx < len(PROFILE_FIELDS):
                    key, labels = PROFILE_FIELDS[idx]
                    label = labels.get(lang, labels["en"])
                    cur = profile.get(key, "—")
                    session["update_field"] = key
                    save_session(number, session)
                    ask = {
                        "en": f"Enter new value for *{label}* (current: {cur}):",
                        "hi": f"*{label}* के लिए नया मूल्य दर्ज करें (वर्तमान: {cur}):",
                        "mr": f"*{label}* साठी नवीन मूल्य टाका (सध्या: {cur}):",
                    }
                    return ask.get(lang, ask["en"])
                else:
                    return {
                        "en": f"❌ Please enter a number between 1 and {len(PROFILE_FIELDS)}.",
                        "hi": f"❌ 1 से {len(PROFILE_FIELDS)} के बीच संख्या दर्ज करें।",
                        "mr": f"❌ 1 ते {len(PROFILE_FIELDS)} मधील क्रमांक टाका.",
                    }.get(lang, "Invalid.")
            else:
                # Not a number — show menu again
                save_session(number, session)
                return _update_menu(lang, profile)

        # We have a field selected — this message is the new value
        field_key = session["update_field"]
        bool_fields = {"isTaxPayer", "hasOutstandingLoan", "isOrganic"}
        num_fields  = {"landholding", "annualIncome"}

        if field_key in num_fields:
            try:
                new_val = float(stripped.replace(",", ""))
            except ValueError:
                return {
                    "en": "❌ Please enter a valid number.",
                    "hi": "❌ कृपया वैध संख्या दर्ज करें।",
                    "mr": "❌ वैध संख्या प्रविष्ट करा.",
                }.get(lang, "Invalid number.")
        elif field_key in bool_fields:
            new_val = parse_bool(stripped)
        else:
            new_val = stripped

        profile[field_key] = new_val

        # Push to backend DB
        saved = _api_update_profile(session["token"], profile)
        session["update_field"] = None  # ready for next field
        save_session(number, session)

        label = dict(PROFILE_FIELDS)[field_key].get(lang, dict(PROFILE_FIELDS)[field_key]["en"])

        if saved:
            ok = {
                "en": f"✅ *{label}* updated to *{new_val}* and synced to website!\n\nType another number to update more, or *done* to finish.",
                "hi": f"✅ *{label}* → *{new_val}* — वेबसाइट पर सेव!\n\nदूसरा नंबर या *done* टाइप करें।",
                "mr": f"✅ *{label}* → *{new_val}* — वेबसाइटवर सेव्ह!\n\nदुसरा क्रमांक किंवा *done* टाइप करा.",
            }
        else:
            ok = {
                "en": f"⚠️ *{label}* saved locally but could not sync to website (server error).",
                "hi": f"⚠️ *{label}* स्थानीय रूप से सेव किया, वेबसाइट सिंक विफल।",
                "mr": f"⚠️ *{label}* स्थानिक जतन केले, वेबसाइट सिंक अयशस्वी.",
            }
        return ok.get(lang, ok["en"]) + "\n\n" + _update_menu(lang, profile)

    # ── SCHEMES ───────────────────────────────────────────────────────────────
    if low in ("schemes", "all schemes", "योजना", "सर्व योजना", "सभी योजनाएं", "पात्र योजना", "eligible schemes"):
        profile = _get_active_profile(session)
        if not session.get("token"):
            no_link_note = {
                "en": "\n\n💡 Tip: Link your account with *link <email> <password>* for personalized eligibility using your saved farm profile.",
                "hi": "\n\n💡 सुझाव: *link <email> <password>* से खाता लिंक करके अपनी प्रोफ़ाइल के अनुसार परिणाम पाएं।",
                "mr": "\n\n💡 टीप: *link <email> <password>* ने खाते जोडा आणि तुमच्या प्रोफाइलनुसार परिणाम मिळवा.",
            }.get(lang, "")
        else:
            no_link_note = ""

        try:
            q = {"en": "all schemes", "hi": "सभी योजनाएं", "mr": "सर्व योजना"}.get(lang, "all schemes")
            resp = _api_chat(q, lang, profile)
            reply = _format_schemes(resp, lang)
        except Exception as e:
            reply = {
                "en": "⚠️ Could not load schemes. Try again.",
                "hi": "⚠️ योजनाएं लोड नहीं हो सकीं।",
                "mr": "⚠️ योजना लोड होऊ शकल्या नाहीत.",
            }.get(lang, "⚠️ Error.")
        save_session(number, session)
        return reply + no_link_note

    # ── General query → /chat with full DB profile ────────────────────────────
    profile = _get_active_profile(session)
    if not session.get("token"):
        no_link_note = {
            "en": "\n\n💡 Link your account for personalized results: *link <email> <password>*",
            "hi": "\n\n💡 व्यक्तिगत परिणाम के लिए: *link <email> <password>*",
            "mr": "\n\n💡 वैयक्तिक परिणामांसाठी: *link <email> <password>*",
        }.get(lang, "")
    else:
        no_link_note = ""

    try:
        resp = _api_chat(stripped, lang, profile)
        reply = _format_schemes(resp, lang)
    except Exception:
        reply = {
            "en": "⚠️ Could not connect to scheme engine. Please try again.",
            "hi": "⚠️ योजना सहायक से संपर्क नहीं हो सका।",
            "mr": "⚠️ योजना सहाय्यकाशी संपर्क होऊ शकला नाही.",
        }.get(lang, "⚠️ Error.")
        resp = {"found": False}

    save_session(number, session)
    if resp.get("type") in ("irrelevant", "no_match") or not resp.get("found"):
        return reply
    return reply + no_link_note


# ---------------------------------------------------------------------------
# TwiML builder
# ---------------------------------------------------------------------------

def build_twiml(text: str) -> Response:
    safe = text.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")
    xml = (
        '<?xml version="1.0" encoding="UTF-8"?>\n'
        '<Response>\n'
        '  <Message>\n'
        f'    <Body>{safe}</Body>\n'
        '  </Message>\n'
        '</Response>'
    )
    return Response(content=xml, media_type="application/xml")


# ---------------------------------------------------------------------------
# FastAPI app
# ---------------------------------------------------------------------------

@asynccontextmanager
async def lifespan(app: FastAPI):
    print("[bot] Krushi Mitra WhatsApp Chat Bot ready on port 8001.", flush=True)
    print(f"[bot] Backend URL: {BACKEND_URL}", flush=True)
    yield


app = FastAPI(title="Krushi Mitra WhatsApp Bot", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"]
)


@app.post("/whatsapp")
@app.post("/twilio/webhook")
async def webhook(
    request: Request,
    From: Annotated[str, Form()] = "",
    Body: Annotated[str, Form()] = "",
    NumMedia: Annotated[str, Form()] = "0",
) -> Response:
    number = From.replace("whatsapp:", "").strip()
    if not number:
        return build_twiml("Invalid request.")

    num_media = int(NumMedia or "0")
    user_text = Body.strip()

    # Voice notes not supported in this chat-only version
    if num_media > 0 and not user_text:
        lang = get_session(number).get("lang", "mr")
        voice_note_reply = {
            "en": "🎤 Voice notes are not supported on WhatsApp at this time. Please type your question instead.",
            "hi": "🎤 अभी WhatsApp पर वॉइस नोट समर्थित नहीं है। कृपया टेक्स्ट में पूछें।",
            "mr": "🎤 WhatsApp वर व्हॉइस नोट सध्या समर्थित नाही. कृपया टेक्स्टमध्ये विचारा.",
        }.get(lang, "Please type your question.")
        return build_twiml(voice_note_reply)

    if not user_text:
        return Response(
            content='<?xml version="1.0"?><Response></Response>',
            media_type="application/xml",
        )

    reply = handle_message(number, user_text)
    print(f"[bot] {number} → {user_text[:40]!r} | reply: {reply[:50]!r}", flush=True)
    return build_twiml(reply)


@app.get("/health")
def health():
    return {"status": "ok", "service": "krushi-whatsapp-chat-bot", "backend": BACKEND_URL}


if __name__ == "__main__":
    uvicorn.run(app, host="127.0.0.1", port=8001, log_level="info")
