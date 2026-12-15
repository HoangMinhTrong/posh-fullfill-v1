// Posh NFG – bộ ghép tin nhắn (mỗi khách một câu khác nhau) + bộ lọc từ Poshmark không cho phép.
// Dùng chung cho: cảm ơn lúc tải label, nhắn theo trạng thái đơn, comment bundle.
// Một tin = lời chào + câu chính (có tên áo/size) + câu hỗ trợ + lời chúc, mỗi phần nhiều cách viết, thứ tự/emoji ngẫu nhiên.
// Tổ hợp đã gửi được nhớ trong chrome.storage để không gửi lại y hệt.

;(() => {
  const pick = (a) => a[Math.floor(Math.random() * a.length)]
  const chance = (p) => Math.random() < p
  const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

  // Tên áo ngắn gọn: bỏ hãng, size, màu thừa → "Vintage Raven Gothic Cottagecore Tee"
  function shortItem(title) {
    let t = (title || '').replace(/\b(Gildan|Comfort Colors|Bella\s*\+?\s*Canvas|NWT|New|Size\s*\w+|XS|S|M|L|XL|XXL|2XL|3XL)\b/gi, ' ')
    t = t.replace(/[|/\\]+/g, ' ').replace(/\s{2,}/g, ' ').trim()
    const words = t.split(' ').filter(Boolean)
    const KIND = /^(t-?shirt|shirt|tee|sweatshirt|hoodie|crewneck|sweater|top)$/i
    const k = words.findIndex((w) => KIND.test(w.replace(/[^\w-]/g, '')))
    let out
    if (k >= 1 && k <= 5) out = words.slice(0, k + 1).join(' ')
    else if (k > 5) out = words.slice(0, 4).join(' ') + ' ' + words[k]
    else out = words.slice(0, 5).join(' ')
    return out.replace(/\s{2,}/g, ' ').trim()
  }

  const G = [
    'Hi @{b}!', 'Hey @{b}!', 'Hello @{b}!', 'Hi there @{b}!', 'Hey there @{b}!', '@{b}, hi!', 'Hello there @{b}!',
    'Hi @{b} 👋', 'Hey @{b} 😊', 'Good day @{b}!', 'Hi hi @{b}!', 'Hello lovely @{b}!',
  ]

  const BODY = {
    thanks: [
      'Thank you so much for picking up the {item}! We\'re getting it packed for you now.',
      'Thanks a bunch for ordering the {item} in size {size} — it\'s being prepped to ship.',
      'So happy you chose the {item}! Your order is being packed with care.',
      'Your {item} is on our packing table right now, thank you for your order!',
      'We really appreciate your purchase of the {item} 🙏 It\'ll be on its way very soon.',
      'Thank you for shopping our closet! The {item} ({size}) is getting ready to ship.',
      'Yay, the {item} found a great home! We\'re preparing your package now.',
      'Big thanks for your order — the {item} will head out shortly.',
      'Your {item} order made our day! We\'re wrapping it up for shipping.',
      'Thank you for supporting our small shop with the {item} purchase! Packing it now.',
      'We got your order for the {item} in {size} and we\'re on it!',
      'Thanks so much! Your {item} is being printed and packed with love.',
    ],
    transit: [
      'Quick update: your {item} is on the move and heading your way 🚚',
      'Good news — the package with your {item} is now in transit!',
      'Your {item} has left and is traveling to you now.',
      'Just letting you know the {item} is on its way, tracking is moving!',
      'Your package is in transit — the {item} should reach you soon.',
      'The {item} is officially on the road to you 📦',
      'Tracking shows your {item} is moving along nicely.',
      'Your order is in the mail and making its way to you!',
      'Heads up, the {item} ({size}) is in transit now.',
      'Your {item} just got scanned and is heading over 🙌',
      'On its way! Your {item} is traveling to you as we speak.',
    ],
    delivered: [
      'Tracking shows your {item} was delivered — how does it look?',
      'Your package should be at your door now! Did the {item} arrive in good shape?',
      'The {item} has been delivered 📦 We hope the fit is just right!',
      'Looks like your {item} arrived! Is everything looking good?',
      'Your order shows as delivered — hope you love the {item}!',
      'The {item} should be with you now. How\'s the size {size} fitting?',
      'Delivered! We\'d love to know the {item} arrived safe and sound.',
      'Your {item} made it to you! Everything okay with your order?',
      'Hope the {item} arrived perfectly 💕 Let us know how you like it.',
      'Your package landed! Hoping the {item} is everything you wanted.',
    ],
    complete: [
      'Thank you again for your {item} order — it was a pleasure!',
      'We hope you\'re enjoying the {item}! Thanks for shopping with us.',
      'It means a lot that you chose our shop for the {item} 💕',
      'Thanks for being such a great buyer! Hope the {item} is a favorite.',
      'So glad your {item} order is all wrapped up — thank you!',
      'We truly appreciate you picking up the {item} from our closet.',
      'Thank you for trusting our small shop with your {item} order!',
      'Hope the {item} is getting lots of wear! Thanks so much.',
      'Your order is complete — thank you for shopping with us 🙏',
      'Thanks again for the {item}! Buyers like you keep our shop going.',
      'Thank you for the {item} order! We add new designs to our closet almost every day — hope to see you again 💕',
      'Hope the {item} became a favorite! Follow our closet for fresh designs each week.',
    ],
    bundle: [
      'I gathered the pieces you liked into one bundle and sent you a special offer 🎁',
      'Your favorites are bundled up with an extra discount just for you.',
      'I put the items you liked together and sent a little deal your way.',
      'Bundling saves on shipping, so I added your likes and sent an offer too 🛍️',
      'Everything you liked is in one bundle now, plus a special price.',
      'I made you a bundle with your favorites and an exclusive offer 😍',
      'Just sent you my best price on the items in your bundle!',
      'Your bundle is ready with a discount inside 💝',
      'Your picks are all here in one bundle with a sweet deal 🍭',
      'I combined your favorites and sent a discounted offer 💫',
      'Sent you an offer on your bundle — one shipping fee for everything!',
      'Your bundle got a special price just now 🙌',
      'Your favorites are bundled with a special price — offers last 24 hours, so grab it while it\'s here ✨',
      'I sent a bundle offer on your likes — one shipping fee for all of them!',
    ],
  }

  const SUPPORT = {
    thanks: [
      'If anything comes up, just message us here on Poshmark.',
      'Any questions at all, we\'re right here on Poshmark.',
      'If you need anything, send us a message here anytime.',
      'Feel free to reach out here if you have questions about your order.',
      'Should anything come up, we\'re happy to help right here.',
      'We\'re always around here on Poshmark if you need us.',
      'Need something? Just drop us a message here.',
      'Questions about your order? Message us here and we\'ll help.',
    ],
    transit: [
      'If you have any questions, just message us here.',
      'We\'re here on Poshmark if you need anything.',
      'Feel free to reach out here anytime.',
      'Any questions, send us a message here!',
      'We\'re happy to help with anything right here.',
      'Let us know here if you need anything at all.',
    ],
    delivered: [
      'If anything isn\'t right, please message us here before accepting so we can help.',
      'If there\'s any issue, just message us here first and we\'ll make it right.',
      'Something not perfect? Reach out here and we\'ll sort it out.',
      'If you have any concerns, message us here and we\'ll take care of it.',
      'Please let us know here if anything is off — we\'re happy to help.',
      'Any problem at all, just message us here before accepting.',
    ],
    complete: [
      'If you\'re happy with it, a 5-star rating and a love note would mean the world to our small shop.',
      'If you loved it, we\'d be so grateful for a 5-star rating and a short love note.',
      'A 5-star rating and a few kind words would really help our little shop grow.',
      'If you have a moment, a 5-star rating and love note would make our day.',
      'Happy with your order? A 5-star rating and love note helps us so much.',
      'If it made you smile, a 5-star rating and a love note would be amazing.',
      'We\'d really appreciate a 5-star rating and love note if you enjoyed it.',
    ],
    bundle: [
      'Happy to help with sizing anytime!',
      'Let me know if you need measurements.',
      'Just ask if you have questions about sizes.',
      'Feel free to pick your sizes at checkout.',
      'Let me know if you\'d like to swap anything.',
      'Any questions, just comment here!',
      'Message me here if you need help choosing.',
    ],
  }

  const CLOSE = [
    'Have a wonderful {day}!', 'Have a great day!', 'Thanks again!', 'Take care!', 'Enjoy the rest of your week!',
    'Wishing you a lovely {day}!', 'Talk soon!', 'Happy {day}!', 'Have a cozy day!', 'Best wishes!',
    'Thanks so much!', 'Enjoy!', 'Stay awesome!', 'Have a beautiful day!',
  ]
  const EMOJI = ['💕', '😊', '✨', '🌸', '🙏', '💛', '🌷', '🤍', '']

  // Poshmark không cho kéo giao dịch/liên lạc ra ngoài → chặn trước khi gửi bất kỳ câu nào
  const BANNED = [
    [/[\w.+-]+@[\w-]+\.[a-z]{2,}/i, 'địa chỉ email'],
    [/\b(?:\+?1[\s.-]?)?\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}\b/, 'số điện thoại'],
    [/https?:\/\/|www\.|\.com\b|\.net\b|\.co\b/i, 'đường link'],
    [/\b(pay\s*pal|venmo|zelle|cash\s*app|cashapp|apple\s*pay|google\s*pay|wire transfer|bitcoin|crypto|gift\s*card)\b/i, 'thanh toán ngoài Poshmark'],
    [/\b(insta(gram)?|facebook|fb|whats\s*app|telegram|snap\s*chat|tiktok|discord|wechat|signal app)\b/i, 'mạng xã hội'],
    [/\b(etsy|ebay|mercari|depop|amazon|shopify|vinted|grailed)\b/i, 'sàn khác'],
    [/\b(text me|call me|email me|dm me|contact me (at|on|via)|my number|off\s*posh|outside (of )?poshmark|off the app|trade|trades)\b/i, 'liên lạc/giao dịch ngoài Poshmark'],
    [/\b(free item|discount code|coupon|in exchange for (a )?(review|rating|love note))\b/i, 'đổi quà lấy đánh giá'],
  ]
  function checkText(text) {
    for (const [re, why] of BANNED) if (re.test(text || '')) return why
    return ''
  }

  // ---------- ghép câu, không lặp ----------
  const USED = 'pfMsgUsed' // { stage: [keys...] } (giữ 400 cái gần nhất)
  async function compose(stage, { buyer = '', title = '', size = '' } = {}) {
    const store = (await chrome.storage.local.get(USED))[USED] || {}
    const used = new Set(store[stage] || [])
    const recentBodies = (store[stage] || []).slice(-6).map((k) => k.split('.')[1])
    const body = BODY[stage] || BODY.thanks
    const sup = SUPPORT[stage] || SUPPORT.thanks
    const item = shortItem(title)
    const noItem = !item
    const day = DAYS[new Date().getDay()]
    let best = null
    for (let i = 0; i < 60; i++) {
      const g = Math.floor(Math.random() * G.length)
      const b = Math.floor(Math.random() * body.length)
      const s = Math.floor(Math.random() * sup.length)
      const c = Math.floor(Math.random() * CLOSE.length)
      const e = Math.floor(Math.random() * EMOJI.length)
      const key = [g, b, s, c].join('.')
      // câu có {size} mà không biết size → bỏ
      if (!size && /\{size\}/.test(body[b])) continue
      if (noItem && /\{item\}/.test(body[b]) && !/(Your|your) \{item\}/.test(body[b])) continue
      best = { g, b, s, c, e, key }
      if (!used.has(key) && !recentBodies.includes(String(b))) break
    }
    const { g, b, s, c, e, key } = best
    const parts = [G[g], body[b], sup[s]]
    // thỉnh thoảng bỏ lời chúc, thỉnh thoảng đảo câu hỗ trợ lên trước lời chúc
    if (chance(0.8)) parts.push(CLOSE[c])
    let text = parts.join(' ')
    if (EMOJI[e] && chance(0.5)) text += ' ' + EMOJI[e]
    text = text.replace(/\{b\}/g, buyer).replace(/\{item\}/g, item || 'order').replace(/\{size\}/g, size).replace(/\{day\}/g, day).replace(/\s{2,}/g, ' ').trim()
    store[stage] = [...(store[stage] || []), key].slice(-400)
    await chrome.storage.local.set({ [USED]: store })
    return text
  }

  window.PFMsg = { compose, checkText, shortItem, _t: { G, BODY, SUPPORT, CLOSE } }
})()
