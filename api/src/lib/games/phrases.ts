/** The few sentences that puzzles add around the chapter's own material. */
interface Phrases {
  whatIsIt: string;
  first: string;
  next: string;
  starts(letter: string, count: number): string;
  orderTitle: string;
  orderWhy: string;
}
const PHRASES: Record<string, Phrases> = {
  en: {
    whatIsIt: "What is it?", first: "First", next: "What comes next?", starts: (l, n) => `It starts with ${l} and has ${n} letters`,
    orderTitle: "Put these ideas in the order the chapter presents them", orderWhy: "This is the order in which the chapter introduces these ideas.",
  },
  hi: {
    whatIsIt: "यह क्या है?", first: "पहले", next: "इसके बाद क्या होता है?", starts: (l, n) => `यह ${l} से शुरू होता है और इसमें ${n} अक्षर हैं`,
    orderTitle: "इन बातों को अध्याय के क्रम में लगाइए", orderWhy: "अध्याय में ये बातें इसी क्रम में आती हैं।",
  },
  bn: {
    whatIsIt: "এটা কী?", first: "প্রথমে", next: "এরপর কী হয়?", starts: (l, n) => `শব্দটি ${l} দিয়ে শুরু এবং এতে ${n}টি অক্ষর আছে`,
    orderTitle: "অধ্যায়ে যে ক্রমে আছে, সেভাবে এগুলি সাজান", orderWhy: "অধ্যায়ে এই ক্রমেই বিষয়গুলি এসেছে।",
  },
  gu: {
    whatIsIt: "આ શું છે?", first: "પહેલાં", next: "એ પછી શું થાય છે?", starts: (l, n) => `આ શબ્દ ${l}થી શરૂ થાય છે અને તેમાં ${n} અક્ષર છે`,
    orderTitle: "આ બાબતોને પ્રકરણના ક્રમમાં ગોઠવો", orderWhy: "પ્રકરણમાં આ બાબતો આ જ ક્રમમાં આવે છે.",
  },
  kn: {
    whatIsIt: "ಇದು ಏನು?", first: "ಮೊದಲು", next: "ಇದರ ನಂತರ ಏನಾಗುತ್ತದೆ?", starts: (l, n) => `ಈ ಪದ ${l} ಅಕ್ಷರದಿಂದ ಆರಂಭವಾಗುತ್ತದೆ ಮತ್ತು ಇದರಲ್ಲಿ ${n} ಅಕ್ಷರಗಳಿವೆ`,
    orderTitle: "ಇವುಗಳನ್ನು ಅಧ್ಯಾಯದಲ್ಲಿರುವ ಕ್ರಮದಲ್ಲಿ ಜೋಡಿಸಿ", orderWhy: "ಅಧ್ಯಾಯದಲ್ಲಿ ಇವು ಇದೇ ಕ್ರಮದಲ್ಲಿ ಬರುತ್ತವೆ.",
  },
  ml: {
    whatIsIt: "ഇത് എന്താണ്?", first: "ആദ്യം", next: "അതിനുശേഷം എന്ത് സംഭവിക്കുന്നു?", starts: (l, n) => `ഈ വാക്ക് ${l} എന്ന അക്ഷരത്തിൽ തുടങ്ങുന്നു, ഇതിൽ ${n} അക്ഷരങ്ങളുണ്ട്`,
    orderTitle: "ഇവയെ അധ്യായത്തിലെ ക്രമത്തിൽ അടുക്കുക", orderWhy: "അധ്യായത്തിൽ ഇവ ഇതേ ക്രമത്തിലാണ് വരുന്നത്.",
  },
  mr: {
    whatIsIt: "हे काय आहे?", first: "आधी", next: "यानंतर काय होते?", starts: (l, n) => `हा शब्द ${l} ने सुरू होतो आणि त्यात ${n} अक्षरे आहेत`,
    orderTitle: "या गोष्टी प्रकरणातील क्रमाने लावा", orderWhy: "प्रकरणात या गोष्टी याच क्रमाने येतात.",
  },
  or: {
    whatIsIt: "ଏହା କ'ଣ?", first: "ପ୍ରଥମେ", next: "ଏହା ପରେ କ'ଣ ହୁଏ?", starts: (l, n) => `ଏହି ଶବ୍ଦ ${l} ରୁ ଆରମ୍ଭ ହୁଏ ଏବଂ ଏଥିରେ ${n}ଟି ଅକ୍ଷର ଅଛି`,
    orderTitle: "ଏଗୁଡ଼ିକୁ ଅଧ୍ୟାୟର କ୍ରମରେ ସଜାନ୍ତୁ", orderWhy: "ଅଧ୍ୟାୟରେ ଏଗୁଡ଼ିକ ଏହି କ୍ରମରେ ଆସିଛି।",
  },
  pa: {
    whatIsIt: "ਇਹ ਕੀ ਹੈ?", first: "ਪਹਿਲਾਂ", next: "ਇਸ ਤੋਂ ਬਾਅਦ ਕੀ ਹੁੰਦਾ ਹੈ?", starts: (l, n) => `ਇਹ ਸ਼ਬਦ ${l} ਨਾਲ ਸ਼ੁਰੂ ਹੁੰਦਾ ਹੈ ਅਤੇ ਇਸ ਵਿੱਚ ${n} ਅੱਖਰ ਹਨ`,
    orderTitle: "ਇਹਨਾਂ ਗੱਲਾਂ ਨੂੰ ਅਧਿਆਇ ਦੇ ਕ੍ਰਮ ਵਿੱਚ ਲਗਾਓ", orderWhy: "ਅਧਿਆਇ ਵਿੱਚ ਇਹ ਗੱਲਾਂ ਇਸੇ ਕ੍ਰਮ ਵਿੱਚ ਆਉਂਦੀਆਂ ਹਨ।",
  },
  ta: {
    whatIsIt: "இது என்ன?", first: "முதலில்", next: "அதன் பிறகு என்ன நடக்கும்?", starts: (l, n) => `இந்தச் சொல் ${l} என்ற எழுத்தில் தொடங்குகிறது, இதில் ${n} எழுத்துகள் உள்ளன`,
    orderTitle: "இவற்றை அத்தியாயத்தில் வரும் வரிசையில் அடுக்குங்கள்", orderWhy: "அத்தியாயத்தில் இவை இதே வரிசையில் வருகின்றன.",
  },
  te: {
    whatIsIt: "ఇది ఏమిటి?", first: "మొదట", next: "దీని తర్వాత ఏమి జరుగుతుంది?", starts: (l, n) => `ఈ పదం ${l}తో మొదలవుతుంది, ఇందులో ${n} అక్షరాలు ఉన్నాయి`,
    orderTitle: "వీటిని అధ్యాయంలోని క్రమంలో అమర్చండి", orderWhy: "అధ్యాయంలో ఇవి ఇదే క్రమంలో వస్తాయి.",
  },
};
export const phrasesFor = (language: string) => PHRASES[language] ?? PHRASES.en;
