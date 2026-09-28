import re
from typing import Dict

DEPT_KEYS = {
    "Finance": ["budget", "payment", "invoice", "treasury", "bajeti", "malipo", "fund", "account", "vote"],
    "Human Resources": ["leave", "recruitment", "staff", "employee", "likizo", "ajira", "salary"],
    "Procurement": ["tender", "purchase", "supply", "rfq", "contract", "ununuzi", "bid"],
    "Legal": ["court", "case", "lawsuit", "legal", "mahakama", "kesi", "opinion"],
    "ICT": ["system", "software", "network", "computer", "mtandao", "tekinolojia"],
    "Administration": ["memo", "circular", "meeting", "ofisi", "mkutano"],
}

def analyze_letter(text: str) -> Dict:
    lower = (text or "").lower()
    suggested = "Administration"
    max_score = 0
    for dept, kws in DEPT_KEYS.items():
        score = sum(1 for k in kws if k in lower)
        if score > max_score:
            max_score = score
            suggested = dept
    sub = re.search(r"(subject|re|kuhusu|somo)\s*[:\-]\s*(.+)", text or "", re.I)
    snd = re.search(r"(from|kutoka)\s*[:\-]\s*(.+)", text or "", re.I)
    urgency = "normal"
    if re.search(r"urgent|asap|immediate|haraka|dharura|critical", lower):
        urgency = "critical"
    elif re.search(r"important|priority|muhimu", lower):
        urgency = "high"
    conf = min(0.95, 0.58 + max_score * 0.08)
    return {
        "sender": (snd.group(2).strip()[:120] if snd else "Unknown sender"),
        "subject": (sub.group(2).strip()[:180] if sub else "No subject detected"),
        "urgency": urgency,
        "suggested_department": suggested,
        "confidence": conf,
    }
