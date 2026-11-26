import { INITIAL_BOOKS, MOCK_USERS } from './mockData';
import { Book, User } from '../types/types';
import { latexToSpeech } from '../engine/tts';
import { buildFormulaCues, detectFormulas } from './text-analysis/formulaDetector';
import {
  synthesizeWithNativeEngine,
  createContentBook,
  getContentBook,
  createContentChapter,
  getContentChapter,
  addContentPage,
  publishContentChapter,
  saveCueMap,
  getCueMap,
  enrollVoiceProfile,
  getEnrolledVoiceProfile,
  deleteEnrolledVoiceProfile,
  listEnrolledVoices,
} from '../services/nativeServices';

// In-memory + LocalStorage storage helpers
const STORAGE_KEYS = {
  BOOKS: 'qm_mock_books',
  USER: 'qm_mock_user',
  TOKEN: 'auth_token',
  NOTES: 'qm_mock_notes',
  DRAFTS: 'qm_mock_drafts',
  GROUPS: 'qm_mock_groups',
  TRANSACTIONS: 'qm_mock_transactions'
};

export function getStoredBooks(): Book[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.BOOKS);
    if (raw) return JSON.parse(raw);
  } catch (e) {
    // fallback
  }
  return INITIAL_BOOKS;
}

export function saveStoredBooks(books: Book[]): void {
  try {
    localStorage.setItem(STORAGE_KEYS.BOOKS, JSON.stringify(books));
  } catch (e) {
    // ignore
  }
}

export function getStoredUser(): User {
  try {
    const raw = localStorage.getItem('user');
    if (raw) return JSON.parse(raw);
  } catch (e) {
    // fallback
  }
  return MOCK_USERS.learner;
}

export async function handleMockFallback<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
  const method = (options.method || 'GET').toUpperCase();
  let body: Record<string, any> = {};
  if (typeof options.body === 'string' && options.body.trim()) {
    try {
      body = JSON.parse(options.body);
    } catch {
      body = {};
    }
  }
  const [urlPath, queryString] = endpoint.split('?');
  const params = new URLSearchParams(queryString || '');

  // 1. Auth routes
  if (urlPath === '/auth/login') {
    const email = (body.email || '').toLowerCase();
    let user = MOCK_USERS.learner;
    if (email.includes('seller') || email.includes('creator') || body.role === 'seller') {
      user = MOCK_USERS.seller;
    } else if (email.includes('admin') || body.role === 'admin') {
      user = MOCK_USERS.admin;
    } else {
      user = {
        ...MOCK_USERS.learner,
        email: body.email || MOCK_USERS.learner.email,
      };
    }
    const token = 'mock_jwt_token_' + Date.now();
    localStorage.setItem(STORAGE_KEYS.TOKEN, token);
    localStorage.setItem('user', JSON.stringify(user));
    return { user, token } as unknown as T;
  }

  if (urlPath === '/auth/register') {
    const role = body.role || 'learner';
    const user: User = {
      id: 'user_' + Date.now(),
      name: body.name || 'New Learner',
      email: body.email || 'user@quantummint.com',
      role: role as any,
      walletBalance: { sll: 500000, usd: 25.0 },
      status: 'Active'
    };
    const token = 'mock_jwt_token_' + Date.now();
    localStorage.setItem(STORAGE_KEYS.TOKEN, token);
    localStorage.setItem('user', JSON.stringify(user));
    return { user, token } as unknown as T;
  }

  // 2. Books routes
  if (urlPath === '/books' || urlPath === '/books/') {
    const books = getStoredBooks();
    if (method === 'POST') {
      const usdPrice = body.priceUSD ?? body.price ?? 10;
      const newBook: Book = {
        id: 'book_' + Date.now(),
        title: body.title || 'Untitled Book',
        author: body.author || 'Author',
        creatorId: body.creatorId || body.authorId || 'seller-1',
        description: body.description || '',
        category: body.category || 'Science',
        genre: body.genre || 'General',
        coverUrl: body.coverUrl || 'icon:book',
        price: usdPrice,
        priceUSD: usdPrice,
        priceSLL: body.priceSLL ?? Math.round(usdPrice * 20000),
        rating: 5.0,
        status: body.status || 'draft',
        pageCount: body.pageCount || 1,
        totalDuration: body.totalDuration || 600,
        reviews: [],
        chapters: body.chapters || [],
        content: body.content || [],
        voiceProfileId: body.voiceProfileId,
        createdAt: new Date().toISOString()
      };
      const updated = [newBook, ...books];
      saveStoredBooks(updated);
      return newBook as unknown as T;
    }
    return books as unknown as T;
  }

  if (urlPath === '/books/my-books') {
    return getStoredBooks().filter(b => b.creatorId === 'seller-1' || b.creatorId === 'user-seller-1') as unknown as T;
  }

  if (urlPath.startsWith('/books/')) {
    const parts = urlPath.split('/');
    const bookId = parts[2];
    const books = getStoredBooks();
    if (method === 'DELETE') {
      const updated = books.filter(b => b.id !== bookId);
      saveStoredBooks(updated);
      return { success: true } as unknown as T;
    }
    const idx = books.findIndex(b => b.id === bookId);
    if (idx >= 0) {
      if (parts[3] === 'publish') {
        books[idx].status = 'published';
        saveStoredBooks(books);
        return books[idx] as unknown as T;
      }
      if (method === 'PUT') {
        books[idx] = { ...books[idx], ...body };
        saveStoredBooks(books);
        return books[idx] as unknown as T;
      }
      return books[idx] as unknown as T;
    }
    return books[0] as unknown as T;
  }

  // 3. Library routes
  if (urlPath === '/library' || urlPath === '/library/') {
    return getStoredBooks() as unknown as T;
  }

  if (urlPath.startsWith('/library/') && urlPath.endsWith('/progress')) {
    return {
      currentChapter: 1,
      currentPosition: 42,
      lastAccessedAt: new Date().toISOString()
    } as unknown as T;
  }

  // 4. Subscriptions routes
  if (urlPath === '/subscriptions/plans') {
    return {
      plans: [
        { id: '12hours', durationHours: 12, priceSLL: 25000, priceUSD: 1.25, priceSLLinUSD: 1.25 },
        { id: '24hours', durationHours: 24, priceSLL: 45000, priceUSD: 2.25, priceSLLinUSD: 2.25 },
        { id: '7days', durationHours: 168, priceSLL: 200000, priceUSD: 10.0, priceSLLinUSD: 10.0 },
        { id: '30days', durationHours: 720, priceSLL: 600000, priceUSD: 30.0, priceSLLinUSD: 30.0 }
      ],
      exchangeRate: 20000
    } as unknown as T;
  }

  if (urlPath === '/subscriptions' && method === 'POST') {
    const planId = String(body.planId || '30days');
    const tierMap: Record<string, 'halfDay' | 'daily' | 'weekly' | 'monthly'> = {
      '12hours': 'halfDay',
      '24hours': 'daily',
      '7days': 'weekly',
      '30days': 'monthly',
    };
    const hoursMap: Record<string, number> = {
      '12hours': 12,
      '24hours': 24,
      '7days': 168,
      '30days': 720,
    };
    const amountMap: Record<string, { usd: number; sll: number }> = {
      '12hours': { usd: 1.25, sll: 25000 },
      '24hours': { usd: 2.25, sll: 45000 },
      '7days': { usd: 10.0, sll: 200000 },
      '30days': { usd: 30.0, sll: 600000 },
    };
    const currency = (body.currency === 'USD' ? 'USD' : 'SLL') as 'USD' | 'SLL';
    const sub = {
      id: `sub_${Date.now()}`,
      userId: getStoredUser().id,
      planId,
      tier: tierMap[planId] || 'monthly',
      status: 'active',
      isActive: true,
      startDate: new Date().toISOString(),
      endDate: new Date(Date.now() + (hoursMap[planId] || 720) * 3600000).toISOString(),
      amount: currency === 'USD' ? (amountMap[planId]?.usd ?? 30) : (amountMap[planId]?.sll ?? 600000),
      currency,
      autoRenew: true
    };
    try {
      localStorage.setItem('qm_mock_subscription', JSON.stringify(sub));
    } catch {
      // ignore
    }
    return sub as unknown as T;
  }

  if (urlPath === '/subscriptions/upgrade' && method === 'POST') {
    const planId = String(body.planId || '30days');
    const tierMap: Record<string, 'halfDay' | 'daily' | 'weekly' | 'monthly'> = {
      '12hours': 'halfDay',
      '24hours': 'daily',
      '7days': 'weekly',
      '30days': 'monthly',
    };
    const sub = {
      id: `sub_${Date.now()}`,
      userId: getStoredUser().id,
      planId,
      tier: tierMap[planId] || 'monthly',
      status: 'active',
      isActive: true,
      startDate: new Date().toISOString(),
      endDate: new Date(Date.now() + 30 * 86400000).toISOString(),
      amount: 30,
      currency: 'USD',
      autoRenew: true
    };
    try {
      localStorage.setItem('qm_mock_subscription', JSON.stringify(sub));
    } catch {
      // ignore
    }
    return sub as unknown as T;
  }

  if (urlPath === '/subscriptions/cancel' && method === 'POST') {
    try {
      const raw = localStorage.getItem('qm_mock_subscription');
      if (raw) {
        const sub = JSON.parse(raw);
        sub.autoRenew = false;
        localStorage.setItem('qm_mock_subscription', JSON.stringify(sub));
      }
    } catch {
      // ignore
    }
    return { success: true } as unknown as T;
  }

  if (urlPath === '/subscriptions/current') {
    try {
      const raw = localStorage.getItem('qm_mock_subscription');
      if (raw) return JSON.parse(raw) as unknown as T;
    } catch {
      // ignore
    }
    return {
      id: 'sub_active_1',
      userId: 'user-1',
      planId: '30days',
      tier: 'monthly',
      status: 'active',
      isActive: true,
      startDate: new Date(Date.now() - 5 * 86400000).toISOString(),
      endDate: new Date(Date.now() + 25 * 86400000).toISOString(),
      expiresAt: new Date(Date.now() + 25 * 86400000).toISOString(),
      amount: 30,
      currency: 'USD',
      autoRenew: true
    } as unknown as T;
  }

  if (urlPath === '/subscriptions/history') {
    return [
      {
        id: 'sub_hist_1',
        planId: '30days',
        status: 'active',
        startDate: new Date(Date.now() - 5 * 86400000).toISOString(),
        endDate: new Date(Date.now() + 25 * 86400000).toISOString(),
        amount: 30.0,
        currency: 'USD'
      }
    ] as unknown as T;
  }

  // 5. Payments & Wallet
  if (urlPath === '/payments/balance') {
    return { sll: 2500000, usd: 120.0 } as unknown as T;
  }

  if (urlPath === '/payments/transactions') {
    return [
      {
        id: 'tx-1',
        userId: 'user-1',
        amount: 30.0,
        type: 'SUBSCRIPTION',
        currency: 'USD',
        status: 'COMPLETED',
        description: '30-Day All-Access Pass',
        createdAt: new Date(Date.now() - 3 * 86400000).toISOString()
      },
      {
        id: 'tx-2',
        userId: 'user-1',
        amount: 50.0,
        type: 'WALLET_DEPOSIT',
        currency: 'USD',
        status: 'COMPLETED',
        description: 'Wallet top-up via Mobile Money',
        createdAt: new Date(Date.now() - 10 * 86400000).toISOString()
      }
    ] as unknown as T;
  }

  if (urlPath === '/payments/deposit' || urlPath === '/payments/withdraw' || urlPath === '/payments/payout') {
    return {
      id: 'tx_' + Date.now(),
      amount: body.amount || 20,
      currency: body.currency || 'USD',
      status: 'COMPLETED',
      type: urlPath.includes('deposit') ? 'DEPOSIT' : 'PAYOUT',
      createdAt: new Date().toISOString()
    } as unknown as T;
  }

  // 6. Creator & Seller
  if (urlPath === '/creator/dashboard/summary' || urlPath === '/earnings') {
    return {
      available_balance: 420.0,
      total_minutes_listened: 14200,
      lifetime_earnings: 1850.0,
      total_published_books: 5,
      totalEarnings: 1850.0,
      subscriptionRevenue: 1200.0,
      payPerUseRevenue: 650.0,
      pendingPayout: 180.0
    } as unknown as T;
  }

  if (urlPath === '/sellers/profile') {
    return {
      id: 'seller-1',
      businessName: 'Quantum Educational Publishing',
      status: 'active',
      commissionRate: 0.85,
      User: { name: 'Dr. Elena Vance', email: 'creator@quantummint.com' }
    } as unknown as T;
  }

  if (urlPath === '/sellers/earnings') {
    const storedBooks = getStoredBooks();
    const baseEarnings = [
      {
        id: 'qm-book-1',
        bookId: 'qm-book-1',
        title: 'Quantum Mechanics & Relativity',
        coverUrl: 'icon:sparkles',
        sales: 86,
        earnings: 18800000,
        earningsUSD: 940,
        earningsSLL: 18800000
      },
      {
        id: 'qm-book-2',
        bookId: 'qm-book-2',
        title: 'Advanced Calculus & Vector Analysis',
        coverUrl: 'icon:ruler',
        sales: 56,
        earnings: 10400000,
        earningsUSD: 520,
        earningsSLL: 10400000
      }
    ];
    const extraBooks = storedBooks
      .filter(b => b.id !== 'qm-book-1' && b.id !== 'qm-book-2')
      .map(b => ({
        id: b.id,
        bookId: b.id,
        title: b.title,
        coverUrl: b.coverUrl || 'icon:book',
        sales: b.id.startsWith('book_') ? 1 : 24,
        earnings: (b.priceSLL ?? 300000) * (b.id.startsWith('book_') ? 1 : 12),
        earningsUSD: (b.priceUSD ?? b.price ?? 15) * (b.id.startsWith('book_') ? 1 : 12),
        earningsSLL: (b.priceSLL ?? 300000) * (b.id.startsWith('book_') ? 1 : 12),
      }));

    return {
      summary: {
        totalEarningsUSD: 1850.0,
        totalEarningsSLL: 37000000,
        pendingPayoutUSD: 180.0,
        pendingPayoutSLL: 3600000,
        totalSales: 142 + extraBooks.length,
        publishedBooks: Math.max(5, storedBooks.length)
      },
      recentPayouts: [
        {
          id: 'payout-1',
          userId: 'seller-1',
          amount: 500.0,
          currency: 'USD',
          status: 'completed',
          type: 'PAYOUT',
          createdAt: '2026-02-28T12:00:00Z'
        }
      ],
      earningsByBook: [...extraBooks, ...baseEarnings]
    } as unknown as T;
  }

  if (urlPath === '/sellers/voices' || urlPath === '/tts/voices') {
    const enrolled = listEnrolledVoices().map((v) => ({
      id: v.id,
      name: v.name || `Educator Voice (${v.educatorId})`,
      language: 'en-US',
      previewUrl: '',
      description: `Custom enrolled voice (${v.status})`,
      status: v.status,
      createdAt: v.createdAt,
    }));
    return [
      { id: 'elena-stem', name: 'Dr. Elena Vance (Academic & STEM)', language: 'en-US', previewUrl: '', description: 'Clear academic voice ideal for physics and mathematics.', status: 'ready', createdAt: '2026-02-01T10:00:00Z' },
      { id: 'marcus-clear', name: 'Prof. Marcus (Clear Vector Mathematics)', language: 'en-GB', previewUrl: '', description: 'Articulate British narration for engineering & calculus.', status: 'ready', createdAt: '2026-02-10T10:00:00Z' },
      { id: 'aminata-tutor', name: 'Aminata (Friendly Educational Tutor)', language: 'en-SL', previewUrl: '', description: 'Warm West African tutor voice tailored for WASSCE prep.', status: 'ready', createdAt: '2026-02-15T10:00:00Z' },
      { id: 'kweku-narrator', name: 'Kweku (Expressive & Narrative)', language: 'en-GH', previewUrl: '', description: 'Engaging narrative cadence for biology & chemistry.', status: 'ready', createdAt: '2026-02-20T10:00:00Z' },
      ...enrolled,
    ] as unknown as T;
  }

  // 7. TTS & Formula (Native Klatt Formant Engine)
  if (urlPath === '/tts/synthesize') {
    const text = String(body.text || 'QuantumMint educational audio synthesis.');
    return synthesizeWithNativeEngine({
      text,
      language: body.language || 'en',
      voiceId: body.voiceId || body.voice,
      speed: typeof body.speed === 'number' ? body.speed : 1.0,
      pitch: typeof body.pitch === 'number' ? body.pitch : 0,
      cues: Array.isArray(body.cues) ? body.cues : undefined,
    }) as unknown as T;
  }

  if (urlPath === '/tts/analyze') {
    const raw = String(body.text || '');
    const formulas = detectFormulas(raw);
    const cues = buildFormulaCues(raw);
    const segments = formulas.length > 0
      ? formulas.map((f) => ({
          type: f.type === 'chemistry' ? 'chemistry' : f.type === 'physics' ? 'physics' : 'formula',
          content: f.content,
          start: f.index,
          end: f.end,
          spoken: latexToSpeech(f.content),
        }))
      : [{ type: 'text', content: raw || 'In quantum physics, the wave function describes state evolution.' }];

    return {
      segments,
      complexity: Number((1.2 + formulas.length * 1.1).toFixed(1)),
      ssml: `<speak>${raw}</speak>`,
      cues,
      visualSync: true,
    } as unknown as T;
  }

  if (urlPath === '/tts/narrate' || urlPath === '/formula/narrate') {
    const formula = String(body.formula || 'E = mc^2');
    return {
      formula,
      spoken: latexToSpeech(formula),
      complexity: Number((1.0 + Math.min(4, formula.length / 12)).toFixed(1)),
      tokens: [
        { symbol: formula, spoken: latexToSpeech(formula), definition: 'Symbolic STEM expression' },
      ]
    } as unknown as T;
  }

  if (urlPath === '/tts/breakdown') {
    const formula = String(body.formula || 'E = mc^2');
    return {
      formula,
      tokens: [
        { symbol: formula, spoken: latexToSpeech(formula), definition: 'Parsed STEM formula' },
      ]
    } as unknown as T;
  }

  if (urlPath === '/tts/multi') {
    const segments = Array.isArray(body.segments) ? body.segments : [];
    const combinedText = segments.map((s: any) => s.text || '').filter(Boolean).join('. ') || 'Educational summary.';
    const res = synthesizeWithNativeEngine({ text: combinedText });
    return { audioBytes: [], audioUrl: res.audioUrl, durationSeconds: Math.round(res.durationMs / 1000) } as unknown as T;
  }

  // Content Service endpoints (/content/book, /chapter, /page, /publish)
  if (urlPath === '/content/book' && method === 'POST') {
    return createContentBook({
      title: String(body.title || 'Untitled Book'),
      authorId: String(body.authorId || 'educator'),
      language: String(body.language || 'en'),
    }) as unknown as T;
  }

  if (urlPath.startsWith('/content/book/')) {
    const publishMatch = urlPath.match(/^\/content\/book\/([^/]+)\/chapter\/([^/]+)\/publish$/);
    if (publishMatch && method === 'POST') {
      return publishContentChapter(publishMatch[1], publishMatch[2]) as unknown as T;
    }

    const pageMatch = urlPath.match(/^\/content\/book\/([^/]+)\/chapter\/([^/]+)\/page$/);
    if (pageMatch && method === 'POST') {
      return addContentPage(pageMatch[1], pageMatch[2], String(body.text || '')) as unknown as T;
    }

    const chapterGetMatch = urlPath.match(/^\/content\/book\/([^/]+)\/chapter\/([^/?]+)/);
    if (chapterGetMatch && method === 'GET') {
      const preview = params.get('preview') === 'true';
      return getContentChapter(chapterGetMatch[1], chapterGetMatch[2], preview) as unknown as T;
    }

    const chapterPostMatch = urlPath.match(/^\/content\/book\/([^/]+)\/chapter$/);
    if (chapterPostMatch && method === 'POST') {
      return createContentChapter(chapterPostMatch[1], String(body.title || 'Untitled Chapter')) as unknown as T;
    }

    const bookMatch = urlPath.match(/^\/content\/book\/([^/]+)$/);
    if (bookMatch && method === 'GET') {
      return getContentBook(bookMatch[1]) as unknown as T;
    }
  }

  // Media Sync Service endpoints (/sync/cues)
  if (urlPath === '/sync/cues' && method === 'POST') {
    return saveCueMap({
      bookId: String(body.bookId || 'kinematics-101'),
      chapterId: String(body.chapterId || 'ch-1'),
      audioId: String(body.audioId || 'native-audio'),
      cues: Array.isArray(body.cues) ? body.cues : [],
    }) as unknown as T;
  }

  if (urlPath.startsWith('/sync/cues/')) {
    const cueMatch = urlPath.match(/^\/sync\/cues\/([^/]+)\/([^/]+)$/);
    if (cueMatch) {
      return getCueMap(cueMatch[1], cueMatch[2]) as unknown as T;
    }
  }

  // Voice Clone Service endpoints (/voice/enroll, /voice/:voiceId)
  if (urlPath === '/voice/enroll' && method === 'POST') {
    const profile = enrollVoiceProfile({
      educatorId: String(body.educatorId || 'educator-1'),
      name: body.name ? String(body.name) : undefined,
      sampleCount: Number(body.sampleCount || 1),
    });
    return { voiceId: profile.id, status: profile.status } as unknown as T;
  }

  if (urlPath.startsWith('/voice/')) {
    const voiceId = urlPath.replace('/voice/', '').split('/')[0];
    if (method === 'DELETE') {
      deleteEnrolledVoiceProfile(voiceId);
      return { ok: true } as unknown as T;
    }
    return getEnrolledVoiceProfile(voiceId) as unknown as T;
  }

  if (urlPath === '/educational/process-page') {
    const raw = String(body.content || '');
    const parts = raw.split(/(\$\$[^$]+\$\$|\$[^$]+\$)/g).map(s => s.trim()).filter(Boolean);
    const cues = (parts.length > 0 ? parts : ['No content provided.']).map((part, idx) => {
      const isFormula = part.startsWith('$') && part.endsWith('$');
      const cleaned = isFormula ? part.replace(/^\$\$?|\$\$?$/g, '').trim() : part;
      return {
        id: idx + 1,
        content: cleaned,
        cue_type: isFormula ? 'formula' : 'text',
        metadata: {
          explanation: isFormula ? `Mathematical expression: ${cleaned}` : cleaned
        }
      };
    });
    return { cues } as unknown as T;
  }

  if (urlPath === '/educational/process-bulk') {
    const books = getStoredBooks();
    const targetIdx = books.findIndex(b => b.id === body.bookId);
    if (targetIdx >= 0 && Array.isArray(body.pages)) {
      const segments = body.pages.flatMap((page: any, pageIdx: number) =>
        Array.isArray(page.segments) && page.segments.length > 0
          ? page.segments.map((s: any, segIdx: number) => ({
              id: s.id || `seg_${pageIdx}_${segIdx}`,
              text: s.content || page.content || '',
              type: s.type === 'math' ? 'FORMULA' : s.type === 'step' ? 'STEP' : 'TEXT',
              visualContent: s.original || s.content || '',
              visualDescription: s.metadata?.explanation || page.title || 'Lesson Segment',
              metadata: s.metadata
            }))
          : [{
              id: `seg_${pageIdx}_0`,
              text: page.content || '',
              type: 'TEXT',
              visualContent: page.content || '',
              visualDescription: page.title || `Page ${pageIdx + 1}`
            }]
      );
      books[targetIdx] = {
        ...books[targetIdx],
        content: segments as any,
        chapters: body.pages.map((p: any, idx: number) => ({
          id: String(p.id || idx + 1),
          title: p.title || `Chapter ${idx + 1}`,
          duration: 300,
          durationMs: 300000
        }))
      };
      saveStoredBooks(books);
    }
    return {
      success: true,
      message: 'Pages processed successfully',
      results: body.pages || []
    } as unknown as T;
  }

  // 8. Learner endpoints
  if (urlPath === '/learner/analytics') {
    return {
      totalReadingTime: 360,
      booksRead: 4,
      streak: 9,
      dailyProgress: [
        { date: '2026-10-28', minutes: 35 },
        { date: '2026-10-29', minutes: 45 },
        { date: '2026-10-30', minutes: 50 },
        { date: '2026-10-31', minutes: 40 },
        { date: '2026-11-01', minutes: 60 },
        { date: '2026-11-02', minutes: 55 },
        { date: '2026-11-03', minutes: 75 }
      ]
    } as unknown as T;
  }

  if (urlPath === '/learner/recommendations') {
    return getStoredBooks().slice(0, 3) as unknown as T;
  }

  if (urlPath === '/learner/leaderboard') {
    return [
      { id: '1', name: 'Sahr Yansaneh', readingTime: 360, rank: 1 },
      { id: '2', name: 'Mariama Bangura', readingTime: 310, rank: 2 },
      { id: '3', name: 'Ibrahim Sesay', readingTime: 280, rank: 3 },
      { id: '4', name: 'Fatmata Koroma', readingTime: 240, rank: 4 }
    ] as unknown as T;
  }

  if (urlPath === '/learner/notes') {
    if (method === 'POST') {
      const note = {
        id: 'note_' + Date.now(),
        bookId: body.bookId,
        pageId: body.pageId || 1,
        content: body.content,
        color: body.color || '#fef08a',
        createdAt: new Date().toISOString()
      };
      return { success: true, note } as unknown as T;
    }
    return [
      {
        id: 'note-1',
        bookId: 'qm-book-1',
        pageId: 1,
        content: 'Remember that Planck constant h connects photon energy and frequency.',
        color: '#fef08a',
        createdAt: '2026-03-01T14:20:00Z'
      }
    ] as unknown as T;
  }

  if (urlPath === '/learner/srs/due') {
    return [
      {
        id: 'srs-1',
        content: 'What is the physical meaning of the Planck-Einstein relation E = h nu?',
        nextReview: new Date(Date.now() + 86400000).toISOString(),
        Book: { title: 'Quantum Mechanics & Relativity', coverUrl: 'icon:sparkles' }
      }
    ] as unknown as T;
  }

  if (urlPath === '/learner/quiz') {
    return {
      id: 'quiz-1',
      questions: [
        {
          id: 'q1',
          question: 'What does the Planck constant h relate in modern physics?',
          options: [
            'Energy and frequency of a photon',
            'Velocity and acceleration of a planet',
            'Mass and volume of a fluid',
            'Electric charge and resistance'
          ],
          correctAnswer: 0,
          explanation: 'E = h nu relates the energy of a photon directly to its oscillation frequency.'
        },
        {
          id: 'q2',
          question: 'In the formula E = mc², what physical constant is represented by c?',
          options: [
            'Speed of sound in air',
            'Speed of light in vacuum',
            'Capacitance of a conductor',
            'Specific heat capacity'
          ],
          correctAnswer: 1,
          explanation: 'c represents the speed of light in vacuum (approx 3 x 10^8 m/s).'
        }
      ]
    } as unknown as T;
  }

  // 9. Admin endpoints
  if (urlPath === '/admin/stats') {
    return {
      totalUsers: 1420,
      totalBooks: 48,
      totalRevenue: 12450.0,
      activeSubscriptions: 340,
      totalSellers: 28,
      pendingSellers: 3,
      pendingBooks: 2,
      pendingRefunds: 1,
      platformRevenueUSD: 12450.0,
      platformRevenueSLL: 249000000
    } as unknown as T;
  }

  if (urlPath === '/admin/sellers') {
    return [
      {
        id: 'seller-1',
        userId: 'user-seller-1',
        businessName: 'Quantum Educational Publishing',
        bio: 'Creating interactive STEM and science textbooks for secondary and undergraduate students.',
        status: 'approved',
        commissionRate: 15,
        rating: 4.9,
        totalSales: 142,
        createdAt: '2026-01-15T10:00:00Z',
        User: { name: 'Dr. Elena Vance', email: 'creator@quantummint.com' }
      },
      {
        id: 'seller-2',
        userId: 'user-seller-2',
        businessName: 'West African Science Press',
        bio: 'Curriculum-aligned biology and chemistry study guides.',
        status: 'pending',
        commissionRate: 15,
        rating: 4.7,
        totalSales: 35,
        createdAt: '2026-02-20T14:30:00Z',
        User: { name: 'Dr. Amadu Jalloh', email: 'amadu@sciencesl.edu' }
      }
    ] as unknown as T;
  }

  if (urlPath.startsWith('/admin/sellers/')) {
    const sellerId = urlPath.replace('/admin/sellers/', '');
    return {
      success: true,
      seller: {
        id: sellerId,
        status: body.status || 'approved',
        commissionRate: body.commissionRate ?? 15
      }
    } as unknown as T;
  }

  if (urlPath === '/admin/books') {
    return getStoredBooks() as unknown as T;
  }

  if (urlPath.startsWith('/admin/books/')) {
    const parts = urlPath.split('/');
    const bookId = parts[3];
    const action = parts[4];
    const books = getStoredBooks();
    if (urlPath === '/admin/books/bulk-status') {
      const ids: string[] = Array.isArray(body.ids) ? body.ids : [];
      const updated = books.map(b => ids.includes(b.id) ? { ...b, status: (body.status || 'published') as any } : b);
      saveStoredBooks(updated);
      return { success: true, count: ids.length } as unknown as T;
    }
    const idx = books.findIndex(b => b.id === bookId);
    if (idx >= 0) {
      const nextStatus = action === 'approve' ? 'published' : action === 'reject' ? 'rejected' : (body.status || books[idx].status);
      books[idx] = { ...books[idx], status: nextStatus };
      saveStoredBooks(books);
      return { success: true, book: books[idx] } as unknown as T;
    }
    return { success: true } as unknown as T;
  }

  if (urlPath === '/admin/users' || urlPath === '/admin/users/role' || urlPath === '/admin/users/adjust-balance') {
    const defaultUsers = [
      MOCK_USERS.learner,
      MOCK_USERS.seller,
      MOCK_USERS.admin,
      {
        id: 'user-4',
        name: 'Mariama Bangura',
        email: 'mariama.b@example.com',
        role: 'learner',
        walletBalance: { sll: 1200000, usd: 60.0 },
        status: 'Active'
      }
    ];
    let usersList: any[] = defaultUsers;
    try {
      const raw = localStorage.getItem('qm_mock_users_list');
      if (raw) usersList = JSON.parse(raw);
    } catch {
      // ignore
    }

    if (urlPath === '/admin/users/role') {
      const nextRole = body.role || 'learner';
      usersList = usersList.map(u => u.id === body.userId ? { ...u, role: nextRole } : u);
      try {
        localStorage.setItem('qm_mock_users_list', JSON.stringify(usersList));
      } catch {
        // ignore
      }
      return { success: true, role: nextRole } as unknown as T;
    }

    if (urlPath === '/admin/users/adjust-balance') {
      const delta = Number(body.amount || 0);
      const curr = body.currency === 'USD' ? 'usd' : 'sll';
      let updatedBal = delta;
      usersList = usersList.map(u => {
        if (u.id !== body.userId) return u;
        const wb = { sll: u.walletBalance?.sll ?? 0, usd: u.walletBalance?.usd ?? 0 };
        wb[curr] = Math.max(0, Number(wb[curr]) + delta);
        updatedBal = wb[curr];
        return { ...u, walletBalance: wb };
      });
      try {
        localStorage.setItem('qm_mock_users_list', JSON.stringify(usersList));
      } catch {
        // ignore
      }
      return { success: true, balance: String(updatedBal) } as unknown as T;
    }

    return usersList.map(u => ({
      ...u,
      sllBalance: u.walletBalance?.sll ?? 0,
      usdBalance: u.walletBalance?.usd ?? 0
    })) as unknown as T;
  }

  if (urlPath === '/admin/payouts' || urlPath.startsWith('/admin/payouts/')) {
    if (method === 'PUT') {
      return {
        success: true,
        transaction: {
          id: urlPath.replace('/admin/payouts/', ''),
          status: body.status || 'approved'
        }
      } as unknown as T;
    }
    return [
      {
        id: 'payout-req-1',
        userId: 'user-seller-1',
        amount: 2500000,
        currency: 'SLL',
        status: 'pending',
        paymentMethod: 'orange_money',
        phoneNumber: '+232 76 555 019',
        createdAt: new Date(Date.now() - 86400000).toISOString(),
        User: { name: 'Dr. Elena Vance' }
      }
    ] as unknown as T;
  }

  if (urlPath === '/admin/transactions') {
    return [
      {
        id: 'tx-admin-1',
        userId: 'user-learner-1',
        amount: 30.0,
        currency: 'USD',
        type: 'SUBSCRIPTION',
        status: 'COMPLETED',
        description: '30-Day All-Access Pass',
        createdAt: new Date(Date.now() - 86400000).toISOString()
      }
    ] as unknown as T;
  }

  if (urlPath === '/admin/health') {
    return {
      status: 'Operational',
      services: [
        { label: 'API Gateway', status: 'operational', latency: '18ms' },
        { label: 'Educational Content Engine', status: 'operational', latency: '22ms' },
        { label: 'Neural TTS Synthesizer', status: 'operational', latency: '42ms' },
        { label: 'Media Sync Service', status: 'operational', latency: '15ms' }
      ]
    } as unknown as T;
  }

  if (urlPath === '/admin/logs') {
    return {
      logs: [
        { id: 'log-1', action: 'BOOK_PUBLISH_APPROVED', targetId: 'qm-book-1', userId: 'admin-1', timestamp: new Date(Date.now() - 3600000).toISOString() },
        { id: 'log-2', action: 'SELLER_VERIFICATION_ACCEPTED', targetId: 'seller-1', userId: 'admin-1', timestamp: new Date(Date.now() - 86400000).toISOString() }
      ],
      total: 2,
      limit: 10,
      offset: 0
    } as unknown as T;
  }

  if (urlPath === '/admin/refunds/stats') {
    return {
      pending: 1,
      approved: 8,
      rejected: 1,
      total: 10,
      totalRefundedSLL: 250000,
      totalRefundedUSD: 12.5
    } as unknown as T;
  }

  if (urlPath === '/admin/refunds') {
    return {
      refunds: [
        {
          id: 'ref-1',
          userId: 'user-learner-1',
          purchaseId: 'pur-1',
          reason: 'Accidental duplicate purchase',
          status: 'pending',
          amount: 15.0,
          currency: 'USD',
          createdAt: new Date(Date.now() - 48 * 3600000).toISOString(),
          Purchase: { Book: { title: 'Quantum Mechanics & Relativity in Practice' } }
        }
      ],
      total: 1,
      limit: 10,
      offset: 0
    } as unknown as T;
  }

  // 10. Search API
  if (urlPath === '/search') {
    const q = (params.get('q') || '').toLowerCase();
    const books = getStoredBooks().filter(b =>
      b.title.toLowerCase().includes(q) ||
      b.author.toLowerCase().includes(q) ||
      b.category.toLowerCase().includes(q) ||
      b.description.toLowerCase().includes(q)
    );
    const concepts = [
      {
        id: 'c-1',
        symbol: 'E = mc^2',
        spoken: 'Energy equals mass times the speed of light squared',
        definition: 'Einstein’s mass-energy equivalence principle connecting inertial mass to relativistic energy.',
        Formula: { Book: { id: 'qm-book-1' } }
      },
      {
        id: 'c-2',
        symbol: '\\hat{H}\\Psi = E\\Psi',
        spoken: 'H-hat psi equals E psi',
        definition: 'Time-independent Schrödinger equation for quantum energy eigenstates.',
        Formula: { Book: { id: 'qm-book-1' } }
      }
    ].filter(c => c.symbol.toLowerCase().includes(q) || c.definition.toLowerCase().includes(q) || c.spoken.toLowerCase().includes(q));

    return {
      results: {
        books,
        concepts
      }
    } as unknown as T;
  }

  // 11. Drafts
  if (urlPath === '/drafts' || urlPath.startsWith('/drafts/')) {
    const defaultDrafts = [
      {
        id: 'draft-1',
        title: 'Electromagnetism & Maxwell Equations Draft',
        metadata: {
          title: 'Electromagnetism & Maxwell Equations',
          author: 'Dr. Elena Vance',
          description: 'Interactive guide to Gauss Law, Faraday Induction, and Maxwell Equations with step-by-step derivations.',
          genre: 'Science & Technology',
          coverImage: ''
        },
        pages: [
          {
            id: 'p1',
            title: 'Page 1: Gauss Law',
            rawText: 'Gauss Law relates net electric flux through a closed surface to the enclosed electric charge: $$\\oint \\mathbf{E} \\cdot d\\mathbf{A} = \\frac{Q_{\\text{enc}}}{\\varepsilon_0}$$.',
            segments: []
          }
        ],
        selectedVoiceId: 'elena-stem',
        lastSavedAt: new Date(Date.now() - 3600000).toISOString()
      }
    ];

    let drafts = defaultDrafts;
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.DRAFTS);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) drafts = parsed;
      }
    } catch {
      // ignore
    }

    if (urlPath.startsWith('/drafts/')) {
      const draftId = urlPath.replace('/drafts/', '');
      if (method === 'DELETE') {
        const filtered = drafts.filter((d: any) => d.id !== draftId);
        try {
          localStorage.setItem(STORAGE_KEYS.DRAFTS, JSON.stringify(filtered));
        } catch {
          // ignore
        }
        return { success: true, message: 'Draft deleted' } as unknown as T;
      }
      const found = drafts.find((d: any) => d.id === draftId) || drafts[0];
      return found as unknown as T;
    }

    if (method === 'POST') {
      const draftId = body.id || ('draft_' + Date.now());
      const draft = {
        id: draftId,
        title: body.title || body.metadata?.title || 'Untitled Draft',
        metadata: {
          title: body.title || '',
          author: 'Dr. Elena Vance',
          description: '',
          genre: 'Education',
          coverImage: '',
          ...(body.metadata || {})
        },
        pages: Array.isArray(body.pages) && body.pages.length > 0
          ? body.pages
          : [{ id: 'p1', title: 'Page 1', rawText: '', segments: [] }],
        selectedVoiceId: body.selectedVoiceId || 'elena-stem',
        lastSavedAt: new Date().toISOString()
      };
      const existingIdx = drafts.findIndex((d: any) => d.id === draftId);
      const updated = existingIdx >= 0
        ? drafts.map((d: any, i: number) => (i === existingIdx ? draft : d))
        : [draft, ...drafts];
      try {
        localStorage.setItem(STORAGE_KEYS.DRAFTS, JSON.stringify(updated));
      } catch {
        // ignore
      }
      return { success: true, draft } as unknown as T;
    }

    return drafts as unknown as T;
  }

  // 12. Settings
  if (urlPath === '/settings/reset' && method === 'POST') {
    try {
      localStorage.removeItem('qm_system_settings');
      localStorage.removeItem(STORAGE_KEYS.BOOKS);
      localStorage.removeItem('qm_mock_users_list');
    } catch {
      // ignore
    }
    return { message: 'Platform data reset complete' } as unknown as T;
  }

  if (urlPath === '/settings') {
    const defaultSettings = {
      siteName: 'QuantumMint Bookstore',
      maintenanceMode: false,
      allowRegistrations: true,
      withdrawalFeePercent: 2.5,
      exchangeRateUsdSll: 20000,
      paymentProviders: {
        stripe: true,
        orange: true,
        afri: true,
        qmoney: true
      },
      defaultTtsModel: 'gemini-2.5-flash-preview-tts',
      enableAiFeatures: true
    };

    if (method === 'PUT') {
      const merged = { ...defaultSettings, ...body };
      try {
        localStorage.setItem('qm_system_settings', JSON.stringify(merged));
      } catch {
        // ignore
      }
      return merged as unknown as T;
    }

    try {
      const raw = localStorage.getItem('qm_system_settings');
      if (raw) return { ...defaultSettings, ...JSON.parse(raw) } as unknown as T;
    } catch {
      // ignore
    }
    return defaultSettings as unknown as T;
  }

  // 13. Support tickets
  if (urlPath === '/support/stats') {
    return {
      openTickets: 3,
      resolvedToday: 12,
      avgResponseTime: '15m',
      satisfaction: 98,
      categoryStats: [
        { category: 'billing', count: 2, avgTime: '12m' },
        { category: 'technical', count: 1, avgTime: '18m' }
      ]
    } as unknown as T;
  }

  if (urlPath === '/support/tickets' || urlPath.startsWith('/support/tickets/')) {
    const defaultTicket = {
      id: 'ticket-1',
      userId: 'user-1',
      userName: 'Sahr Yansaneh',
      category: 'technical',
      subject: 'Audio synchronization question',
      description: 'How do I download chapters for offline playback?',
      priority: 'normal',
      status: 'open',
      createdAt: new Date(Date.now() - 7200000).toISOString(),
      updatedAt: new Date(Date.now() - 3600000).toISOString(),
      Messages: [
        {
          id: 'msg-1',
          ticketId: 'ticket-1',
          senderId: 'user-1',
          senderName: 'Sahr Yansaneh',
          senderRole: 'learner',
          message: 'How do I download chapters for offline playback?',
          createdAt: new Date(Date.now() - 7200000).toISOString(),
          updatedAt: new Date(Date.now() - 7200000).toISOString()
        },
        {
          id: 'msg-2',
          ticketId: 'ticket-1',
          senderId: 'support-1',
          senderName: 'QuantumMint Support',
          senderRole: 'support',
          message: 'Open any book in the Interactive Reader and tap Download Chapter for Offline Use.',
          createdAt: new Date(Date.now() - 3600000).toISOString(),
          updatedAt: new Date(Date.now() - 3600000).toISOString()
        }
      ]
    };

    if (urlPath.endsWith('/reply') && method === 'POST') {
      const ticketId = urlPath.split('/')[3] || 'ticket-1';
      return {
        id: `msg_${Date.now()}`,
        ticketId,
        senderId: getStoredUser().id,
        senderName: getStoredUser().name,
        senderRole: getStoredUser().role,
        message: body.message || '',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      } as unknown as T;
    }

    if (urlPath.startsWith('/support/tickets/')) {
      const ticketId = urlPath.replace('/support/tickets/', '');
      return { ...defaultTicket, id: ticketId } as unknown as T;
    }

    if (method === 'POST') {
      return {
        ...defaultTicket,
        id: `ticket_${Date.now()}`,
        subject: body.subject || defaultTicket.subject,
        description: body.description || defaultTicket.description,
        category: body.category || 'technical',
        priority: body.priority || 'normal',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      } as unknown as T;
    }

    return [defaultTicket] as unknown as T;
  }

  if (urlPath === '/admin/gift-book') {
    return {
      success: true,
      count: body.recipientType === 'all' ? 4 : 1,
      message: body.recipientType === 'all' ? 'Gift book delivered to all learners!' : 'Gift book delivered to recipient!'
    } as unknown as T;
  }

  if (urlPath === '/groups' || urlPath.startsWith('/groups/')) {
    const defaultGroups = [
      {
        id: 'group-1',
        name: 'Freetown Secondary STEM Scholars',
        description: 'Sponsored WASSCE STEM cohort across senior secondary schools.',
        type: 'ORGANIZATION',
        status: 'active',
        maxMembers: 500,
        prepaidBalance: 4500000,
        currency: 'SLL',
        GroupSponsor: { name: 'Ministry of Education', email: 'stem@education.gov.sl' },
        GroupMembers: [{ id: 'm1' }, { id: 'm2' }, { id: 'm3' }]
      }
    ];
    let groups = defaultGroups;
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.GROUPS);
      if (raw) groups = JSON.parse(raw);
    } catch {
      // ignore
    }
    if (urlPath.startsWith('/groups/')) {
      const parts = urlPath.split('/');
      const groupId = parts[2];
      const action = parts[3];
      const idx = groups.findIndex((g: any) => g.id === groupId);
      if (idx >= 0) {
        if (action === 'activate') {
          groups[idx].status = 'active';
          localStorage.setItem(STORAGE_KEYS.GROUPS, JSON.stringify(groups));
          return { success: true, group: groups[idx] } as unknown as T;
        }
        if (action === 'balance') {
          groups[idx].prepaidBalance = Number(groups[idx].prepaidBalance || 0) + Number(body.amount || 0);
          localStorage.setItem(STORAGE_KEYS.GROUPS, JSON.stringify(groups));
          return { success: true, balance: String(groups[idx].prepaidBalance) } as unknown as T;
        }
        if (action === 'members') {
          const emails: string[] = Array.isArray(body.userEmails) ? body.userEmails : [];
          groups[idx].GroupMembers = [
            ...(groups[idx].GroupMembers || []),
            ...emails.map((email, i) => ({ id: `m_${Date.now()}_${i}`, email }))
          ];
          localStorage.setItem(STORAGE_KEYS.GROUPS, JSON.stringify(groups));
          return { success: true, addedCount: emails.length, missingEmails: [] } as unknown as T;
        }
        if (action === 'subscriptions') {
          return { success: true, message: 'Group subscriptions activated' } as unknown as T;
        }
      }
      return { success: true } as unknown as T;
    }
    if (method === 'POST') {
      const created = {
        id: `group_${Date.now()}`,
        name: body.name || 'New Group',
        description: body.description || '',
        type: body.type || 'CUG',
        status: 'pending',
        maxMembers: body.maxMembers || 100,
        prepaidBalance: Number(body.prepaidBalance || 0),
        currency: body.currency || 'SLL',
        GroupSponsor: body.sponsorEmail ? { name: body.sponsorEmail, email: body.sponsorEmail } : undefined,
        GroupMembers: []
      };
      groups = [created, ...groups];
      try {
        localStorage.setItem(STORAGE_KEYS.GROUPS, JSON.stringify(groups));
      } catch {
        // ignore
      }
      return { success: true, group: created } as unknown as T;
    }
    return groups as unknown as T;
  }

  if (urlPath === '/referrals/code') {
    const code = `REF-${(getStoredUser().id || 'QM100').slice(0, 6).toUpperCase()}`;
    return { code, link: `${window.location.origin}/register?ref=${code}` } as unknown as T;
  }

  if (urlPath === '/referrals') {
    return [
      { id: 'ref-1', name: 'Alice Smith', email: 'alice@example.com', status: 'active', joinedDate: '2026-02-15', earnings: 5 }
    ] as unknown as T;
  }

  if (urlPath === '/referrals/earnings') {
    return { total: 25, pending: 5 } as unknown as T;
  }

  if (urlPath === '/earnings/payouts') {
    return [] as unknown as T;
  }

  if (urlPath === '/usage/history') {
    return [] as unknown as T;
  }

  if (urlPath === '/learner/sessions/start') {
    return { sessionId: `session_${Date.now()}` } as unknown as T;
  }

  if (urlPath.startsWith('/learner/srs/review/')) {
    return { success: true, nextReview: new Date(Date.now() + 3 * 86400000).toISOString() } as unknown as T;
  }

  if (urlPath === '/refunds/eligible-purchases') {
    return [
      {
        id: 'pur-elig-1',
        amount: 15,
        currency: 'USD',
        createdAt: new Date(Date.now() - 86400000 * 2).toISOString(),
        book: { id: 'qm-book-1', title: 'Quantum Mechanics & Relativity in Practice', coverUrl: 'icon:sparkles' }
      }
    ] as unknown as T;
  }

  if (urlPath === '/refunds') {
    if (method === 'POST') {
      return {
        success: true,
        message: 'Refund request submitted for review',
        refundRequest: {
          id: `ref_${Date.now()}`,
          userId: 'user-learner-1',
          purchaseId: body.purchaseId,
          reason: body.reason,
          status: 'pending',
          amount: 15,
          currency: 'USD',
          createdAt: new Date().toISOString()
        }
      } as unknown as T;
    }
    return [] as unknown as T;
  }

  // Generic fallback for any other endpoints
  return { success: true, message: 'Mock response OK' } as unknown as T;
}
