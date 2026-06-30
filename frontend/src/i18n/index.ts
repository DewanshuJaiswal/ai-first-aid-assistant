import type { Language } from '../types';

type Dict = Record<string, string>;

const en: Dict = {
  app_title: 'Emergency First-Aid Assistant',
  app_subtitle: 'Evidence-based guidance until professional help arrives',
  disclaimer:
    'This assistant provides first-aid guidance only. It is not a substitute for professional medical care. In an emergency, call 102 / 108 / 112.',
  call_now: 'Call now',
  emergency_call: 'Call emergency services',
  describe_emergency: 'Describe the emergency...',
  send: 'Send',
  quick_select: 'Quick select an emergency',
  start_triage: 'Start guided triage',
  hands_free: 'Hands-free voice mode',
  listening: 'Listening...',
  speak_now: 'Speak now',
  stop: 'Stop',
  find_hospitals: 'Find nearby hospitals',
  upload_image: 'Analyze a wound/burn photo',
  yes: 'Yes',
  no: 'No',
  severity_green: 'Mild',
  severity_yellow: 'Urgent',
  severity_red: 'Critical',
  sources: 'Sources',
  thinking: 'Thinking...',
  triage_complete: 'Guidance complete. Keep monitoring the person.',
  not_diagnosis: 'Not a medical diagnosis',
  tab_chat: 'Chat',
  tab_triage: 'Triage',
  tab_locator: 'Hospitals',
  tab_image: 'Photo',
};

const hi: Dict = {
  app_title: 'आपातकालीन प्राथमिक चिकित्सा सहायक',
  app_subtitle: 'पेशेवर मदद आने तक साक्ष्य-आधारित मार्गदर्शन',
  disclaimer:
    'यह सहायक केवल प्राथमिक चिकित्सा मार्गदर्शन देता है। यह पेशेवर चिकित्सा देखभाल का विकल्प नहीं है। आपात स्थिति में 102 / 108 / 112 पर कॉल करें।',
  call_now: 'अभी कॉल करें',
  emergency_call: 'आपातकालीन सेवाओं को कॉल करें',
  describe_emergency: 'आपात स्थिति का वर्णन करें...',
  send: 'भेजें',
  quick_select: 'आपात स्थिति चुनें',
  start_triage: 'निर्देशित ट्राइएज शुरू करें',
  hands_free: 'हैंड्स-फ्री वॉइस मोड',
  listening: 'सुन रहे हैं...',
  speak_now: 'अब बोलें',
  stop: 'रोकें',
  find_hospitals: 'नज़दीकी अस्पताल खोजें',
  upload_image: 'घाव/जलने की तस्वीर का विश्लेषण करें',
  yes: 'हाँ',
  no: 'नहीं',
  severity_green: 'हल्का',
  severity_yellow: 'अत्यावश्यक',
  severity_red: 'गंभीर',
  sources: 'स्रोत',
  thinking: 'सोच रहे हैं...',
  triage_complete: 'मार्गदर्शन पूरा हुआ। व्यक्ति पर नज़र रखें।',
  not_diagnosis: 'चिकित्सा निदान नहीं',
  tab_chat: 'चैट',
  tab_triage: 'ट्राइएज',
  tab_locator: 'अस्पताल',
  tab_image: 'तस्वीर',
};

const dicts: Record<Language, Dict> = { en, hi };

export function createTranslator(lang: Language) {
  const dict = dicts[lang] || en;
  return (key: string) => dict[key] || en[key] || key;
}
