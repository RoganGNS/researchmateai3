// File: /lib/utils/bibtex-utils.ts
// BibTeX parsing and formatting utilities
// ============================================================================

/**
 * Escape special characters for LaTeX/BibTeX
 * Ensures proper rendering in LaTeX environments
 */
import type { Citation } from '@/lib/types';

/**
 * Centralized function to escape special characters for LaTeX/BibTeX
 * Ensures proper rendering in LaTeX environments
 */
export function escapeBibtexField(str: string): string {
  if (!str) return '';
  
  return str
    // Escape LaTeX special characters
    .replace(/\\/g, '\\textbackslash{}')
    .replace(/&/g, '\\&')
    .replace(/%/g, '\\%')
    .replace(/\$/g, '\\$')
    .replace(/#/g, '\\#')
    .replace(/_/g, '\\_')
    .replace(/\{/g, '\\{')
    .replace(/\}/g, '\\}')
    .replace(/~/g, '\\textasciitilde{}')
    .replace(/\^/g, '\\textasciicircum{}')
    // Handle quotes
    .replace(/"/g, "''")
    // Handle common diacritics
    .replace(/[àáäâ]/g, '\\`{a}')
    .replace(/[èéëê]/g, '\\`{e}')
    .replace(/[ìíïî]/g, '\\`{i}')
    .replace(/[òóöô]/g, '\\`{o}')
    .replace(/[ùúüû]/g, '\\`{u}');
}

/**
 * Unescape LaTeX special characters when importing BibTeX
 */
export function unescapeBibtexField(str: string): string {
  if (!str) return '';
  
  return str
    .replace(/\\&/g, '&')
    .replace(/\\%/g, '%')
    .replace(/\\\$/g, '$')
    .replace(/\\#/g, '#')
    .replace(/\\_/g, '_')
    .replace(/\\{/g, '{')
    .replace(/\\}/g, '}')
    .replace(/\\textbackslash\{\}/g, '\\')
    .replace(/\\textasciitilde\{\}/g, '~')
    .replace(/\\textasciicircum\{\}/g, '^')
    .replace(/''/g, '"')
    .replace(/\\[`']\{([aeiou])\}/g, '$1');
}

/**
 * Parse BibTeX format with proper unescaping
 */
export function parseBibtex(bibtex: string): Omit<Citation, 'id'>[] {
  const citations: Omit<Citation, 'id'>[] = [];
  const entries = bibtex.match(/@\w+\{[^@]+\}/g) || [];
  
  for (const entry of entries) {
    // Extract fields with proper unescaping
    const extractField = (fieldName: string): string | undefined => {
      const regex = new RegExp(`${fieldName}\\s*=\\s*[{"]([^}"]+)[}"]`, 'i');
      const match = entry.match(regex);
      if (!match) return undefined;
      
      // Unescape LaTeX special characters
      return unescapeBibtexField(match[1]);
    };
    
    const title = extractField('title');
    const author = extractField('author');
    const year = extractField('year');
    const journal = extractField('journal');
    const doi = extractField('doi');
    const url = extractField('url');
    
    if (title) {
      citations.push({
        sourceTitle: title,
        formats: {
          apa: '',
          mla: '',
          chicago: '',
          ieee: '',
          harvard: '',
          bibtex: entry
        },
        metadata: {
          authors: author ? author.split(' and ').map(a => a.trim()) : undefined,
          year: year ? parseInt(year) : undefined,
          journal: journal,
          doi: doi,
          url: url,
          generatedAt: new Date().toISOString()
        }
      });
    }
  }
  
  return citations;
}

/**
 * Format citation for BibTeX export with proper escaping
 */
export function formatCitationForBibtex(citation: Citation): string {
  const { metadata } = citation;
  const entryType = metadata?.journal ? 'article' : 'misc';
  const citeKey = citation.id.replace(/[^a-zA-Z0-9]/g, '');
  
  let bibtex = `@${entryType}{${citeKey},\n`;
  
  // Title (required)
  bibtex += `  title = {${escapeBibtexField(citation.sourceTitle)}},\n`;
  
  // Authors
  if (metadata?.authors && metadata.authors.length > 0) {
    const escapedAuthors = metadata.authors.map(escapeBibtexField).join(' and ');
    bibtex += `  author = {${escapedAuthors}},\n`;
  }
  
  // Year
  if (metadata?.year) {
    bibtex += `  year = {${metadata.year}},\n`;
  }
  
  // Journal
  if (metadata?.journal) {
    bibtex += `  journal = {${escapeBibtexField(metadata.journal)}},\n`;
  }
  
  // DOI
  if (metadata?.doi) {
    bibtex += `  doi = {${metadata.doi}},\n`;
  }
  
  // URL
  if (metadata?.url) {
    bibtex += `  url = {${metadata.url}},\n`;
  }
  
  // Remove trailing comma and close
  bibtex = bibtex.slice(0, -2) + '\n}';
  
  return bibtex;
}