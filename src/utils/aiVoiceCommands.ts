import { AiLanguage } from '../types';
import { AppRoutes } from './urlRouting';

export type AiVoiceCommand =
  | { type: 'new_chat'; spokenFeedback: string }
  | { type: 'close_widget'; spokenFeedback: string }
  | { type: 'open_history'; spokenFeedback: string }
  | { type: 'close_history'; spokenFeedback: string }
  | { type: 'voice_help'; spokenFeedback: string }
  | { type: 'mute_voice'; spokenFeedback: string }
  | { type: 'unmute_voice'; spokenFeedback: string }
  | { type: 'repeat_reply'; spokenFeedback: string }
  | { type: 'hands_free_on'; spokenFeedback: string }
  | { type: 'hands_free_off'; spokenFeedback: string }
  | { type: 'set_language'; language: AiLanguage; spokenFeedback: string }
  | { type: 'resolution_yes'; spokenFeedback: string }
  | { type: 'resolution_no'; spokenFeedback: string }
  | { type: 'escalate_human'; spokenFeedback: string }
  | { type: 'track_ticket'; ticketNumber: string; spokenFeedback: string }
  | { type: 'navigate'; path: string; label: string; spokenFeedback: string };

export const VOICE_COMMAND_EXAMPLES: { category: string; examples: string[] }[] = [
  {
    category: 'Ask Anything (Auto-Send)',
    examples: [
      '"Where is my order?"',
      '"Payment deducted but order not created"',
      '"Download my e-book invoice"',
    ],
  },
  {
    category: 'Quick Navigation',
    examples: [
      '"Open E-Books"',
      '"Go to My Library"',
      '"Open My Orders"',
      '"Open Offline Store ERP"',
    ],
  },
  {
    category: 'Voice & Chat Controls',
    examples: [
      '"Hands free on" / "Hands free off"',
      '"Switch to Hindi" / "Switch to English"',
      '"Repeat" / "Mute" / "New chat"',
      '"Talk to human" / "Close chat"',
    ],
  },
];

const ROUTE_DESTINATIONS: { pattern: RegExp; path: string; label: string }[] = [
  { pattern: /^(home|home\s*page|main\s*page)$/i, path: AppRoutes.home(), label: 'Home' },
  { pattern: /^(shop|products?|catalog|store\s*products?)$/i, path: AppRoutes.products(), label: 'Products' },
  { pattern: /^(deals?|offers?)$/i, path: AppRoutes.deals(), label: 'Deals' },
  { pattern: /^(new\s*arrivals?)$/i, path: AppRoutes.newArrivals(), label: 'New Arrivals' },
  { pattern: /^(e[\s-]*books?|digital\s*publications?|books?)$/i, path: AppRoutes.ebooks(), label: 'E-Books' },
  { pattern: /^(my\s*library|library|purchased\s*books?)$/i, path: AppRoutes.myLibrary(), label: 'My Library' },
  { pattern: /^(cart|my\s*cart|shopping\s*cart)$/i, path: AppRoutes.cart(), label: 'Cart' },
  { pattern: /^(checkout)$/i, path: AppRoutes.checkout(), label: 'Checkout' },
  { pattern: /^(orders?|my\s*orders?|order\s*history)$/i, path: AppRoutes.orders(), label: 'My Orders' },
  { pattern: /^(track\s*page|tracking\s*page|order\s*tracking\s*page)$/i, path: AppRoutes.track(), label: 'Order Tracking' },
  { pattern: /^(wishlist|my\s*wishlist)$/i, path: AppRoutes.wishlist(), label: 'Wishlist' },
  { pattern: /^(account|my\s*account|profile|my\s*profile)$/i, path: AppRoutes.account(), label: 'My Account' },
  { pattern: /^(support\s*page|support\s*portal|help\s*page)$/i, path: AppRoutes.support(), label: 'Support Page' },
  { pattern: /^(offline\s*stores?(?:\s*erp)?|store\s*erp|erp|store\s*registration)$/i, path: AppRoutes.offlineStores(), label: 'Offline Store ERP' },
  { pattern: /^(b2b|b2b\s*portal|wholesale|wholesale\s*catalog)$/i, path: AppRoutes.b2bOverview(), label: 'B2B Wholesale Portal' },
  { pattern: /^(login|sign\s*in|login\s*page)$/i, path: AppRoutes.login(), label: 'Login' },
  { pattern: /^(register|sign\s*up|create\s*account)$/i, path: AppRoutes.register(), label: 'Register' },
  { pattern: /^(gst\s*input\s*credit|gst\s*credit)$/i, path: AppRoutes.gstInputCredit(), label: 'GST Input Credit' },
];

/**
 * Normalizes speech transcript and checks if it matches an executable AI Voice Command.
 * Returns null when the spoken text should be sent to the AI Support backend as a query.
 */
export function parseAiVoiceCommand(
  rawTranscript: string,
  options?: { hasConfirmationBar?: boolean }
): AiVoiceCommand | null {
  let text = String(rawTranscript || '')
    .trim()
    .replace(/[.?!,।]+$/g, '')
    .replace(/\s+/g, ' ');

  if (!text) return null;

  // Strip optional wake words like "Hey Kogniti", "OK Assistant"
  text = text
    .replace(/^(?:hey|hi|ok|okay|hello)\s+(?:kogniti|ai|assistant)\s+/i, '')
    .replace(/^kogniti\s+/i, '')
    .trim();

  const lower = text.toLowerCase();

  // 1. Chat & UI controls
  if (/^(new chat|start new chat|naya chat|clear chat|reset chat|start over|fresh chat)$/i.test(lower)) {
    return { type: 'new_chat', spokenFeedback: 'Starting a new conversation.' };
  }
  if (/^(close chat|close assistant|close ai|minimize chat|exit chat|band karo|chat band karo)$/i.test(lower)) {
    return { type: 'close_widget', spokenFeedback: 'Closing AI Support.' };
  }
  if (/^(open history|show history|chat history|past chats|previous chats|purani chat)$/i.test(lower)) {
    return { type: 'open_history', spokenFeedback: 'Opening conversation history.' };
  }
  if (/^(close history|hide history)$/i.test(lower)) {
    return { type: 'close_history', spokenFeedback: 'Hiding conversation history.' };
  }
  if (/^(voice commands?|voice help|help voice|what can you do|show commands|command list)$/i.test(lower)) {
    return {
      type: 'voice_help',
      spokenFeedback:
        'You can ask any support question, say Open E-Books, Open My Orders, Hands free on, Switch to Hindi, Repeat, Mute, or Talk to human.',
    };
  }

  // 2. Voice & Language controls
  if (/^(mute|mute voice|voice off|stop speaking|stop talking|chup|quiet|silence|awaz band)$/i.test(lower)) {
    return { type: 'mute_voice', spokenFeedback: '' };
  }
  if (/^(unmute|unmute voice|voice on|speak replies|read aloud|bol kar batao|awaz on)$/i.test(lower)) {
    return { type: 'unmute_voice', spokenFeedback: 'Voice replies enabled.' };
  }
  if (/^(repeat|repeat that|repeat last|say again|dobara bolo|phir se bolo)$/i.test(lower)) {
    return { type: 'repeat_reply', spokenFeedback: '' };
  }
  if (/^(hands\s*free on|enable hands\s*free|hands\s*free mode|voice mode on|continuous voice|auto listen on)$/i.test(lower)) {
    return {
      type: 'hands_free_on',
      spokenFeedback: 'Hands-free voice mode is now active. Ask your question anytime.',
    };
  }
  if (/^(hands\s*free off|disable hands\s*free|voice mode off|stop listening|stop voice mode|auto listen off)$/i.test(lower)) {
    return { type: 'hands_free_off', spokenFeedback: 'Hands-free listening paused.' };
  }
  if (/^(switch to hindi|speak hindi|hindi mode|hindi mein|hindi language|hindi mein baat karo)$/i.test(lower)) {
    return {
      type: 'set_language',
      language: 'hi',
      spokenFeedback: 'अब मैं हिंदी में आपकी सहायता करूँगा। कृपया अपना प्रश्न पूछें।',
    };
  }
  if (/^(switch to hinglish|hinglish mode|hinglish)$/i.test(lower)) {
    return {
      type: 'set_language',
      language: 'hinglish',
      spokenFeedback: 'Hinglish mode active hai. Aap apna sawaal pooch sakte hain.',
    };
  }
  if (/^(switch to english|speak english|english mode|english language)$/i.test(lower)) {
    return {
      type: 'set_language',
      language: 'en',
      spokenFeedback: 'Switched to English. How can I help you?',
    };
  }
  if (/^(auto language|language auto)$/i.test(lower)) {
    return {
      type: 'set_language',
      language: 'auto',
      spokenFeedback: 'Automatic language detection enabled.',
    };
  }

  // 3. Resolution & Human Handover
  if (
    options?.hasConfirmationBar &&
    /^(yes|haan|ha|ji|yes resolved|issue resolved|problem solved|resolved|it worked|haan solve ho gaya)$/i.test(lower)
  ) {
    return { type: 'resolution_yes', spokenFeedback: 'Great! Marking your issue as resolved.' };
  }
  if (/^(yes my issue is resolved|issue is resolved|problem is solved)$/i.test(lower)) {
    return { type: 'resolution_yes', spokenFeedback: 'Great! Marking your issue as resolved.' };
  }
  if (
    options?.hasConfirmationBar &&
    /^(no|nahi|no still need help|still need help|not resolved|not solved|nahi hua)$/i.test(lower)
  ) {
    return { type: 'resolution_no', spokenFeedback: 'Okay, please tell me what is still wrong.' };
  }
  if (
    /^(talk to human|speak to human|human support|human agent|human executive|connect to human|connect to agent|customer care executive|insaan se baat|agent se baat)$/i.test(
      lower
    )
  ) {
    return { type: 'escalate_human', spokenFeedback: 'Connecting you to a human support executive.' };
  }

  // 4. Direct Ticket Tracking via voice (normalizing spaced digits/segments like "km sup 2026 000001")
  const ticketCmdMatch = text.match(/^(?:track|open|show|check)\s+(?:ticket\s+)?(km[\s-]*sup[\s-]*\d{4}[\s-]*\d{3,8})$/i);
  if (ticketCmdMatch) {
    const normalizedTicket = ticketCmdMatch[1].toUpperCase().replace(/[\s-]+/g, '-');
    return {
      type: 'track_ticket',
      ticketNumber: normalizedTicket,
      spokenFeedback: `Opening status for ticket ${normalizedTicket}.`,
    };
  }

  // 5. Site Search via explicit "search <query>" / "search for <query>"
  const searchMatch = text.match(/^(?:search|search\s+products?|search\s+store)\s+(?:for\s+)?(.{2,80})$/i);
  if (searchMatch) {
    const q = searchMatch[1].trim();
    if (q && !/^(my order|ticket|status)$/i.test(q)) {
      return {
        type: 'navigate',
        path: AppRoutes.search(q),
        label: `Search: ${q}`,
        spokenFeedback: `Searching for ${q}.`,
      };
    }
  }

  // 6. Explicit Website Navigation ("open <section>" / "go to <section>")
  const navMatch = text.match(/^(?:open|go\s+to|show|take\s+me\s+to|navigate\s+to|kholo|chalo)\s+(.+)$/i);
  if (navMatch) {
    const target = navMatch[1].trim();
    for (const dest of ROUTE_DESTINATIONS) {
      if (dest.pattern.test(target)) {
        return {
          type: 'navigate',
          path: dest.path,
          label: dest.label,
          spokenFeedback: `Opening ${dest.label}.`,
        };
      }
    }
  }

  return null;
}
