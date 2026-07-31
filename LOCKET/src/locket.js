const axios = require("axios");
const config = require("../../config");

const LOCKET_API = "https://api.locketcamera.com";
const FIREBASE_AUTH_URL = "https://www.googleapis.com/identitytoolkit/v3/relyingparty/verifyPassword";
const FIREBASE_REFRESH_URL = "https://securetoken.googleapis.com/v1/token";

const FIREBASE_HEADERS = {
  "Content-Type": "application/json",
  "Accept-Language": "en-US",
  "User-Agent": "FirebaseAuth.iOS/10.23.1 com.locket.Locket/1.82.0 iPhone/18.0 hw/iPhone12_1",
  "X-Ios-Bundle-Identifier": "com.locket.Locket",
  "X-Client-Version": "iOS/FirebaseSDK/10.23.1/FirebaseCore-iOS",
  "X-Firebase-GMPID": "1:641029076083:ios:cc8eb46290d69b234fa606",
  "X-Firebase-Client": "H4sIAAAAAAAAAKtWykhNLCpJSk0sKVayio7VUSpLLSrOzM9TslIyUqoFAFyivEQfAAAA",
};

function locketHeaders(idToken) {
  return { "Content-Type": "application/json", Authorization: `Bearer ${idToken}` };
}

async function login(email, password) {
  const res = await axios.post(
    `${FIREBASE_AUTH_URL}?key=${config.FIREBASE_API_KEY}`,
    { email, password, returnSecureToken: true, clientType: "CLIENT_TYPE_IOS" },
    { headers: FIREBASE_HEADERS }
  );
  return {
    idToken: res.data.idToken,
    refreshToken: res.data.refreshToken,
    uid: res.data.localId,
  };
}

async function refreshIdToken(refreshToken) {
  const res = await axios.post(
    `${FIREBASE_REFRESH_URL}?key=${config.FIREBASE_API_KEY}`,
    { grantType: "refresh_token", refreshToken },
    { headers: FIREBASE_HEADERS }
  );
  return {
    idToken: res.data.id_token,
    refreshToken: res.data.refresh_token,
  };
}

async function fetchLatestMoment(idToken) {
  const res = await axios.post(
    `${LOCKET_API}/getLatestMomentV2`,
    { data: { last_fetch: Math.floor(Date.now() / 1000) - 86400, should_count_missed_moments: true } },
    { headers: locketHeaders(idToken) }
  );
  const data = res.data?.result?.data;
  if (!data?.length) return null;
  const m = data[0];
  return {
    id: m.canonical_uid,
    uid: m.user,
    thumbnail_url: m.thumbnail_url,
    video_url: m.video_url || null,
    caption: m.caption || null,
    date: m.date,
  };
}

async function fetchUserProfile(uid, idToken) {
  try {
    const res = await axios.post(
      `${LOCKET_API}/fetchUserV2`,
      { data: { user_uid: uid } },
      { headers: locketHeaders(idToken) }
    );
    return res.data?.result?.data || null;
  } catch {
    return null;
  }
}

async function acceptFriendRequest(idToken, userUid) {
  const res = await axios.post(
    `${LOCKET_API}/acceptFriendRequest`,
    { data: { user_uid: userUid } },
    { headers: locketHeaders(idToken) }
  );
  return res.data?.result || null;
}

async function sendFriendRequest(idToken, userUid) {
  const res = await axios.post(
    `${LOCKET_API}/sendFriendRequest`,
    { data: { user_uid: userUid } },
    { headers: locketHeaders(idToken) }
  );
  return res.data?.result || null;
}

async function fetchPendingFriendRequests(idToken, botUid) {
  const projectId = "locket-4252a";
  const url = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/users/${botUid}/incoming_friend_requests`;

  try {
    console.log(`[Locket] fetchPendingFriendRequests -> Firestore users/${botUid}/incoming_friend_requests`);
    const res = await axios.get(url, {
      headers: { Authorization: `Bearer ${idToken}` },
    });

    const documents = res.data?.documents || [];
    return documents.map(doc => {
      const fields = doc.fields || {};
      return {
        uid: fields.requesting_user?.stringValue || null,
      };
    }).filter(r => r.uid);
  } catch (err) {
    const status = err?.response?.status;
    const detail = JSON.stringify(err?.response?.data) || err.message;
    throw new Error(`[fetchPendingFriendRequests] ${status || "?"} ${detail}`);
  }
}

module.exports = { login, refreshIdToken, fetchLatestMoment, fetchUserProfile, acceptFriendRequest, sendFriendRequest, fetchPendingFriendRequests };