/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { GoogleGenAI } from "@google/genai";
import { 
  MapPin, 
  Utensils, 
  Star, 
  Clock, 
  Navigation, 
  Loader2, 
  ChevronRight,
  DollarSign,
  Footprints,
  Car,
  Bus,
  Bike
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

// Initialize Gemini
const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

type PriceRange = 'cheap' | 'moderate' | 'expensive';
type TransportMode = 'walking' | 'driving' | 'transit' | 'bicycling';

interface Restaurant {
  name: string;
  rating: number;
  priceLevel: string;
  address: string;
  openNow: boolean;
  mapsUrl: string;
  distance?: string;
  description?: string;
}

export default function App() {
  const [location, setLocation] = useState<{ lat: number; lng: number } | null>(null);
  const [priceRange, setPriceRange] = useState<PriceRange>('moderate');
  const [transportMode, setTransportMode] = useState<TransportMode>('walking');
  const [loading, setLoading] = useState(false);
  const [recommendations, setRecommendations] = useState<Restaurant[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    // Get user location on mount
    if ("geolocation" in navigator) {
      navigator.geolocation.getCurrentPosition(
        (position) => {
          setLocation({
            lat: position.coords.latitude,
            lng: position.coords.longitude
          });
        },
        (err) => {
          setError("Please enable location access to find restaurants near you.");
          console.error("Geolocation error:", err);
        }
      );
    } else {
      setError("Geolocation is not supported by your browser.");
    }
  }, []);

  const getRecommendations = async () => {
    if (!location) {
      setError("Waiting for location...");
      return;
    }

    setLoading(true);
    setError(null);
    setRecommendations([]);

    try {
      const priceText = {
        cheap: "budget-friendly ($)",
        moderate: "mid-range ($$)",
        expensive: "upscale ($$$)"
      }[priceRange];

      const prompt = `Find 3 highly-rated restaurants currently open near me. 
      Preference: ${priceText} price range. 
      I am traveling by ${transportMode}. 
      Provide the restaurant name, rating, price level, address, and a brief reason why it's recommended. 
      Include the Google Maps URL for each.`;

      const response = await ai.models.generateContent({
        model: "gemini-2.5-flash",
        contents: prompt,
        config: {
          tools: [{ googleMaps: {} }],
          toolConfig: {
            retrievalConfig: {
              latLng: {
                latitude: location.lat,
                longitude: location.lng
              }
            }
          }
        },
      });

      // Extract grounding chunks for URLs
      const groundingChunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks || [];
      const mapsLinks = groundingChunks
        .filter(chunk => chunk.maps?.uri)
        .map(chunk => ({
          uri: chunk.maps!.uri,
          title: chunk.maps!.title
        }));

      // Parse the text response to get structured data
      // Since we can't use responseSchema with googleMaps, we'll ask Gemini for a clean format and parse it
      // Or better, we can just use the text and the links.
      // Let's try to extract 3 distinct blocks.
      
      const text = response.text || "";
      const lines = text.split('\n');
      
      // Simple heuristic to group text with links
      const results: Restaurant[] = [];
      const restaurantBlocks = text.split(/\d\.\s+/).filter(b => b.trim().length > 0);

      restaurantBlocks.slice(0, 3).forEach((block, index) => {
        const nameMatch = block.match(/^([^\n]+)/);
        const name = nameMatch ? nameMatch[1].trim() : "Recommended Restaurant";
        
        // Find a link that matches the name or just use the index
        const link = mapsLinks.find(l => l.title?.toLowerCase().includes(name.toLowerCase()))?.uri 
                   || mapsLinks[index]?.uri 
                   || `https://www.google.com/maps/search/${encodeURIComponent(name)}`;

        results.push({
          name,
          rating: parseFloat(block.match(/(\d\.\d)/)?.[1] || "4.0"),
          priceLevel: priceRange === 'cheap' ? '$' : priceRange === 'moderate' ? '$$' : '$$$',
          address: "Nearby",
          openNow: true,
          mapsUrl: link,
          description: block.trim()
        });
      });

      setRecommendations(results);
    } catch (err) {
      console.error("Error fetching recommendations:", err);
      setError("Failed to get recommendations. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F5F5F0] text-[#1A1A1A] font-sans p-4 md:p-8">
      <div className="max-w-2xl mx-auto">
        {/* Header */}
        <header className="mb-12 text-center">
          <motion.div 
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            className="inline-flex items-center justify-center w-16 h-16 bg-[#5A5A40] rounded-full mb-4 text-white"
          >
            <Utensils size={32} />
          </motion.div>
          <motion.h1 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="text-4xl font-serif font-light tracking-tight mb-2"
          >
            QuickBite Finder
          </motion.h1>
          <p className="text-[#5A5A40] opacity-70 italic">Curated dining, moments away.</p>
        </header>

        {/* Controls */}
        <section className="bg-white rounded-3xl p-6 shadow-sm mb-8 border border-black/5">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Price Selector */}
            <div>
              <label className="text-xs uppercase tracking-widest font-semibold text-[#5A5A40] mb-3 block">Price Range</label>
              <div className="flex gap-2">
                {(['cheap', 'moderate', 'expensive'] as PriceRange[]).map((p) => (
                  <button
                    key={p}
                    onClick={() => setPriceRange(p)}
                    className={`flex-1 py-3 rounded-xl text-sm transition-all ${
                      priceRange === p 
                      ? 'bg-[#5A5A40] text-white shadow-md' 
                      : 'bg-[#F5F5F0] text-[#5A5A40] hover:bg-[#E5E5E0]'
                    }`}
                  >
                    {p === 'cheap' ? '$' : p === 'moderate' ? '$$' : '$$$'}
                  </button>
                ))}
              </div>
            </div>

            {/* Transport Selector */}
            <div>
              <label className="text-xs uppercase tracking-widest font-semibold text-[#5A5A40] mb-3 block">Travel Mode</label>
              <div className="flex gap-2">
                {[
                  { id: 'walking', icon: Footprints },
                  { id: 'driving', icon: Car },
                  { id: 'transit', icon: Bus },
                  { id: 'bicycling', icon: Bike }
                ].map((m) => (
                  <button
                    key={m.id}
                    onClick={() => setTransportMode(m.id as TransportMode)}
                    className={`flex-1 py-3 rounded-xl flex items-center justify-center transition-all ${
                      transportMode === m.id 
                      ? 'bg-[#5A5A40] text-white shadow-md' 
                      : 'bg-[#F5F5F0] text-[#5A5A40] hover:bg-[#E5E5E0]'
                    }`}
                  >
                    <m.icon size={20} />
                  </button>
                ))}
              </div>
            </div>
          </div>

          <button
            onClick={getRecommendations}
            disabled={loading || !location}
            className="w-full mt-8 bg-[#1A1A1A] text-white py-4 rounded-2xl font-medium flex items-center justify-center gap-2 hover:bg-black transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {loading ? (
              <>
                <Loader2 className="animate-spin" size={20} />
                Finding the best spots...
              </>
            ) : (
              <>
                <Navigation size={20} />
                Recommend 3 Places
              </>
            )}
          </button>
        </section>

        {/* Error Message */}
        {error && (
          <motion.div 
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="bg-red-50 text-red-600 p-4 rounded-2xl text-sm mb-8 text-center border border-red-100"
          >
            {error}
          </motion.div>
        )}

        {/* Recommendations List */}
        <div className="space-y-4">
          <AnimatePresence mode="popLayout">
            {recommendations.map((res, idx) => (
              <motion.div
                key={res.name + idx}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95 }}
                transition={{ delay: idx * 0.1 }}
                className="bg-white rounded-3xl p-6 shadow-sm border border-black/5 hover:shadow-md transition-shadow group"
              >
                <div className="flex justify-between items-start mb-4">
                  <div>
                    <h3 className="text-xl font-serif font-medium mb-1">{res.name}</h3>
                    <div className="flex items-center gap-3 text-sm text-[#5A5A40]">
                      <span className="flex items-center gap-1">
                        <Star size={14} className="fill-yellow-400 text-yellow-400" />
                        {res.rating}
                      </span>
                      <span className="opacity-30">•</span>
                      <span className="font-mono">{res.priceLevel}</span>
                      <span className="opacity-30">•</span>
                      <span className="flex items-center gap-1 text-emerald-600 font-medium">
                        <Clock size={14} />
                        Open Now
                      </span>
                    </div>
                  </div>
                  <a 
                    href={res.mapsUrl} 
                    target="_blank" 
                    rel="noopener noreferrer"
                    className="w-10 h-10 rounded-full bg-[#F5F5F0] flex items-center justify-center text-[#5A5A40] group-hover:bg-[#5A5A40] group-hover:text-white transition-all"
                  >
                    <ChevronRight size={20} />
                  </a>
                </div>
                
                <p className="text-sm text-[#1A1A1A]/70 leading-relaxed line-clamp-3">
                  {res.description?.split('\n').slice(1).join(' ') || "A highly rated local favorite perfect for your current preference."}
                </p>
                
                <div className="mt-4 pt-4 border-t border-[#F5F5F0] flex items-center gap-2 text-xs text-[#5A5A40] font-medium uppercase tracking-wider">
                  <MapPin size={14} />
                  View on Google Maps
                </div>
              </motion.div>
            ))}
          </AnimatePresence>

          {!loading && recommendations.length === 0 && !error && (
            <div className="text-center py-20 opacity-20">
              <MapPin size={48} className="mx-auto mb-4" />
              <p>Your recommendations will appear here.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
