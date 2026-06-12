#!/usr/bin/env node
/**
 * MAXX Social Distribution Node (X / Twitter API v2)
 * Pushes the compiled video and metadata to X.
 */

import fs from 'fs';
import path from 'path';
import { TwitterApi } from 'twitter-api-v2';
import { config } from 'dotenv';

config({ path: path.join(process.cwd(), '.env') });

const OUT_DIR = path.join(process.cwd(), 'scripts/social_factory/output');
const VIDEO_FILE = path.join(OUT_DIR, 'final_short.mp4');

// Ensure keys exist
const { TWITTER_API_KEY, TWITTER_API_SECRET, TWITTER_ACCESS_TOKEN, TWITTER_ACCESS_SECRET } = process.env;

if (!TWITTER_API_KEY || !TWITTER_ACCESS_TOKEN) {
    console.error("\n[MAXX FACTORY ERROR] Missing X/Twitter API credentials in .env");
    console.error("Please populate TWITTER_API_KEY, TWITTER_API_SECRET, TWITTER_ACCESS_TOKEN, TWITTER_ACCESS_SECRET");
    process.exit(1);
}

const client = new TwitterApi({
    appKey: TWITTER_API_KEY,
    appSecret: TWITTER_API_SECRET,
    accessToken: TWITTER_ACCESS_TOKEN,
    accessSecret: TWITTER_ACCESS_SECRET,
});

async function distribute() {
    console.log(`\n=== 🚀 MAXX SOCIAL DISTRIBUTION NODE ===\n`);
    
    if (!fs.existsSync(VIDEO_FILE)) {
        console.error(`[ERROR] Video file not found: ${VIDEO_FILE}`);
        console.error(`Make sure to run generate_short.mjs first.`);
        process.exit(1);
    }
    
    console.log(`Uploading media to X servers...`);
    
    try {
        // 1. Upload media (chunked)
        const mediaId = await client.v1.uploadMedia(VIDEO_FILE);
        console.log(`Media uploaded successfully. Media ID: ${mediaId}`);
        
        // 2. Draft the Tweet
        const tweetText = `Stop paying for subscriptions you forgot about. Our AI hunts down dead subscriptions and cancels them automatically.\n\nSave $500/year. Secure your wallet 👇\nhttps://xoras-apex.surge.sh/apps/sub-sentry\n\n#AI #PersonalFinance #Tech`;
        
        // 3. Publish Tweet
        console.log(`Publishing Tweet...`);
        const { data: createdTweet } = await client.v2.tweet(tweetText, { media: { media_ids: [mediaId] } });
        
        console.log(`✅ SUCCESS! Video distributed to X.`);
        console.log(`View live at: https://twitter.com/user/status/${createdTweet.id}`);
        
    } catch (e) {
        console.error(`[ERROR] Distribution failed: ${e.message}`);
        console.error(e.data || "");
    }
}

distribute();
