// Counting visitors. This file is the only place in the game that knows which company hosts it.
// Vercel sets VITE_VERCEL_ENV by itself while it builds the site, so visitors are counted on the live site only. In a build made
// anywhere else (AWS S3, your own computer) the variable is missing and nothing of this ends up in the finished game.
// For another service, load its script here instead.

// Vercel Web Analytics - tracks page views
import { inject } from '@vercel/analytics';

if (import.meta.env.VITE_VERCEL_ENV === 'production') {
  // Initialize Vercel Web Analytics
  inject();
  
  // Vercel Insights (Speed Insights) - performance monitoring
  window.va ||= function () { (window.vaq ||= []).push(arguments); };
  // "optional" tells the loading screen in index.html that the game runs without this script, for example when an ad blocker stops it
  const s = document.createElement('script'); s.src = '/_vercel/insights/script.js'; s.defer = true; s.dataset.optional = ''; document.head.append(s);
}
