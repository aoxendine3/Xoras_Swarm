import axios from 'axios';

/**
 * GumroadProductAgent (Affiliate Ingress Node)
 * Mandate: Legal, API-driven data retrieval for product tracking and creator monitoring.
 * Security: Uses OAuth Bearer tokens; zero-scraping policy.
 */
export class GumroadProductAgent {
    constructor(accessToken) {
        this.token = accessToken;
        this.baseURL = 'https://api.gumroad.com/v2';
    }

    /**
     * getMyProducts: Lists authenticated user's products.
     */
    async getMyProducts() {
        if (!this.token) return [];
        try {
            console.log('[GumroadAgent] API: Fetching authenticated product list...');
            const response = await axios.get(`${this.baseURL}/products`, {
                headers: { Authorization: `Bearer ${this.token}` }
            });
            return response.data.products || [];
        } catch (e) {
            console.error('[GumroadAgent] API_ERROR: Failed to fetch products:', e.message);
            return [];
        }
    }

    /**
     * getSales: Tracks sales data for a specific product.
     */
    async getSales(productId) {
        if (!this.token) return [];
        try {
            const response = await axios.get(`${this.baseURL}/sales`, {
                headers: { Authorization: `Bearer ${this.token}` },
                params: { product_id: productId }
            });
            return response.data.sales || [];
        } catch (e) {
            console.error(`[GumroadAgent] API_ERROR: Failed to fetch sales for ${productId}:`, e.message);
            return [];
        }
    }

    /**
     * monitorCreator: Retrieves public profile data for a specific creator handle.
     * Uses the public profile endpoint (Accept: application/json) to avoid scraping.
     */
    async monitorCreator(creatorHandle) {
        try {
            console.log(`[GumroadAgent] MONITOR: Checking public profile for ${creatorHandle}...`);
            const response = await axios.get(`https://gumroad.com/${creatorHandle}`, {
                headers: { 'Accept': 'application/json' }
            });
            
            // Note: Gumroad's public JSON response varies by profile settings
            return {
                creator: creatorHandle,
                productCount: response.data.products?.length || 0,
                lastUpdated: new Date().toISOString()
            };
        } catch (e) {
            console.warn(`[GumroadAgent] MONITOR_WARNING: Creator ${creatorHandle} profile unavailable or private.`);
            return null;
        }
    }
}
