/**
 * Stealth browser service — dùng puppeteer-extra + stealth plugin để bypass TikTok bot detection.
 * Một browser instance duy nhất được tái sử dụng cho toàn bộ app.
 */

import { createRequire } from 'module';
const require = createRequire(import.meta.url);

const puppeteer = require('puppeteer-extra');
const StealthPlugin = require('puppeteer-extra-plugin-stealth');
puppeteer.use(StealthPlugin());

import { loadCookies } from './tiktok.js';

const CHROME_PATH = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

let browserInstance = null;

// ─── Helpers ──────────────────────────────────────────────────────────────────

/** Parse cookie string → Puppeteer format */
function parseCookies(cookieStr) {
  return cookieStr.split(';').map(p => {
    const eq = p.indexOf('=');
    if (eq < 0) return null;
    const name = p.slice(0, eq).trim();
    const value = p.slice(eq + 1).trim();
    if (!name || !value) return null;
    return { name, value, domain: '.tiktok.com', path: '/', secure: true };
  }).filter(Boolean);
}

/** Lấy hoặc khởi tạo browser instance */
async function getBrowser() {
  if (browserInstance && browserInstance.isConnected()) return browserInstance;

  console.log('[browser] Launching stealth browser...');
  browserInstance = await puppeteer.launch({
    executablePath: CHROME_PATH,
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage'],
  });

  browserInstance.on('disconnected', () => {
    console.log('[browser] Browser disconnected');
    browserInstance = null;
  });

  console.log('[browser] Browser ready');
  return browserInstance;
}

/** Tạo page mới với cookies của user */
async function newPage() {
  const browser = await getBrowser();
  const page = await browser.newPage();
  await page.setUserAgent(UA);
  await page.setViewport({ width: 1280, height: 800 });

  const cookieStr = loadCookies();
  if (cookieStr) {
    const cookies = parseCookies(cookieStr);
    if (cookies.length > 0) await page.setCookie(...cookies);
  }

  return page;
}

/** Đóng browser (gọi khi shutdown) */
export async function closeBrowser() {
  if (browserInstance) {
    await browserInstance.close();
    browserInstance = null;
  }
}

// ─── Public API ───────────────────────────────────────────────────────────────

/**
 * Lấy tất cả posts của một channel bằng cách navigate + scroll.
 * Intercepts /api/post/item_list/ responses.
 *
 * @param {string} profileUrl  - https://www.tiktok.com/@username
 * @param {number} maxItems    - Số posts tối đa
 * @param {Function} onProgress - Callback (count) => void
 * @returns {Promise<object[]>} Raw TikTok itemList items
 */
export async function scrapeChannelPosts(profileUrl, maxItems = 500, onProgress = null) {
  const page = await newPage();
  const allItems = [];
  let done = false;

  const responseHandler = async (res) => {
    const u = res.url();
    if (!u.includes('/api/post/item_list/')) return;
    try {
      const body = await res.text();
      if (!body || body.length < 10) return;
      const data = JSON.parse(body);
      const items = data.itemList || [];
      allItems.push(...items);
      if (onProgress) onProgress(allItems.length);
      if (!data.hasMore || allItems.length >= maxItems) done = true;
    } catch (e) { /* ignore parse errors */ }
  };

  page.on('response', responseHandler);

  try {
    await page.goto(profileUrl, { waitUntil: 'domcontentloaded', timeout: 30000 }).catch(() => {});
    await wait(2000);

    // Scroll để trigger lazy-load thêm posts
    let scrollAttempts = 0;
    const maxScrolls = Math.ceil(maxItems / 15) + 5;

    while (!done && allItems.length < maxItems && scrollAttempts < maxScrolls) {
      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
      await wait(1500);
      scrollAttempts++;
    }

    await wait(1000); // Đợi response cuối
  } finally {
    page.off('response', responseHandler);
    await page.close().catch(() => {});
  }

  return allItems.slice(0, maxItems);
}

/**
 * Lấy detail của 1 post — navigate tới profile page rồi tìm post trong item_list responses.
 *
 * @param {string} postUrl       - Full TikTok post URL
 * @param {string} username      - TikTok username
 * @param {string} awemeId       - Post ID
 * @returns {Promise<object>}    Raw TikTok item struct
 */
export async function scrapePostDetail(postUrl, username, awemeId) {
  const page = await newPage();
  let found = null;

  const responseHandler = async (res) => {
    if (found) return;
    const u = res.url();
    if (!u.includes('/api/post/item_list/') && !u.includes('/api/item/detail/')) return;
    try {
      const body = await res.text();
      if (!body || body.length < 10) return;
      const data = JSON.parse(body);

      if (u.includes('/api/item/detail/')) {
        const item = data?.itemInfo?.itemStruct;
        if (item?.id === awemeId) found = item;
      } else if (u.includes('/api/post/item_list/')) {
        const match = (data.itemList || []).find(i => i.id === awemeId);
        if (match) found = match;
      }
    } catch (e) { /* ignore */ }
  };

  page.on('response', responseHandler);

  try {
    // Navigate to user profile (works with stealth)
    const profileUrl = `https://www.tiktok.com/@${username}`;
    await page.goto(profileUrl, { waitUntil: 'domcontentloaded', timeout: 25000 }).catch(() => {});
    await wait(2000);

    // Nếu chưa tìm thấy, scroll thêm
    for (let i = 0; i < 5 && !found; i++) {
      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
      await wait(1500);
    }
  } finally {
    page.off('response', responseHandler);
    await page.close().catch(() => {});
  }

  if (!found) throw new Error(`Post ${awemeId} not found (may be too old or private)`);
  return found;
}

/**
 * Lấy user info từ HTML hydration.
 *
 * @param {string} username
 * @returns {Promise<{secUid, userInfo}>}
 */
export async function scrapeUserInfo(username) {
  const cookieStr = loadCookies();
  const headers = {
    'User-Agent': UA,
    'Accept': 'text/html,application/xhtml+xml',
    'Accept-Language': 'en-US,en;q=0.9',
    'Cookie': cookieStr,
  };

  const res = await fetch(`https://www.tiktok.com/@${username}`, { headers });
  const html = await res.text();

  const match = html.match(/<script id="__UNIVERSAL_DATA_FOR_REHYDRATION__"[^>]*>(.*?)<\/script>/s);
  if (!match) throw new Error('Cannot find hydration data');

  const data = JSON.parse(match[1]);
  const scope = data['__DEFAULT_SCOPE__'] || {};
  const userDetail = scope['webapp.user-detail'];

  if (!userDetail?.userInfo?.user?.secUid) {
    throw new Error(`User @${username} not found or page not accessible`);
  }

  return {
    secUid: userDetail.userInfo.user.secUid,
    user: {
      uniqueId: userDetail.userInfo.user.uniqueId,
      nickname: userDetail.userInfo.user.nickname,
      secUid: userDetail.userInfo.user.secUid,
      avatarThumb: userDetail.userInfo.user.avatarThumb,
      avatarMedium: userDetail.userInfo.user.avatarMedium,
    },
    stats: userDetail.userInfo.stats || {},
  };
}

/**
 * Lấy comments của 1 post.
 * Approach: navigate tới profile, click video để mở overlay, scroll để load hết comments.
 *
 * @param {string} username
 * @param {string} awemeId
 * @param {number} maxComments
 * @param {Function} onProgress
 * @returns {Promise<object[]>} Raw TikTok comments
 */
export async function scrapeComments(username, awemeId, maxComments = 2000, onProgress = null) {
  const page = await newPage();
  const allComments = [];
  let done = false;

  const responseHandler = async (res) => {
    const u = res.url();
    if (!u.includes('/api/comment/list/')) return;
    try {
      const body = await res.text();
      if (!body) return;
      const data = JSON.parse(body);
      const comments = data.comments || [];
      allComments.push(...comments);
      if (onProgress) onProgress(allComments.length);
      if (!data.has_more || data.has_more === 0 || allComments.length >= maxComments) done = true;
    } catch (e) { /* ignore */ }
  };

  page.on('response', responseHandler);

  try {
    // Navigate to profile page (works with stealth)
    await page.goto(`https://www.tiktok.com/@${username}`, {
      waitUntil: 'domcontentloaded', timeout: 25000
    }).catch(() => {});
    await wait(2000);

    // Click on the specific video link to open video overlay
    const videoLink = await page.$(`a[href*="/video/${awemeId}"]`);
    if (!videoLink) {
      // Scroll down to find the video
      let found = false;
      for (let i = 0; i < 5 && !found; i++) {
        await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
        await wait(1500);
        const el = await page.$(`a[href*="/video/${awemeId}"]`);
        if (el) { await el.click(); found = true; break; }
      }
      if (!found) throw new Error(`Video ${awemeId} not found on profile page`);
    } else {
      await videoLink.click();
    }

    await wait(3000); // Đợi comments load lần đầu

    // Scroll trong video overlay để load thêm comments
    let scrollAttempts = 0;
    const maxScrolls = Math.ceil(maxComments / 20) + 5;

    while (!done && allComments.length < maxComments && scrollAttempts < maxScrolls) {
      // Scroll comment container (tìm element scroll được)
      await page.evaluate(() => {
        const commentContainer = document.querySelector('[class*="CommentListContainer"], [class*="comment-list"], [data-e2e="comment-list"]');
        if (commentContainer) commentContainer.scrollTop += 800;
        else window.scrollTo(0, document.body.scrollHeight);
      });
      await wait(1000);
      scrollAttempts++;
    }

    await wait(1000);
  } finally {
    page.off('response', responseHandler);
    await page.close().catch(() => {});
  }

  return allComments.slice(0, maxComments);
}

function wait(ms) {
  return new Promise(r => setTimeout(r, ms));
}
