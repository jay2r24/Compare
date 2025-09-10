import DiffMatchPatch from 'diff-match-patch';

// Enhanced comparison function that creates mutual comparison with precise highlighting
export const compareHtmlDocuments = async (leftHtml, rightHtml) => {
  console.log("Starting enhanced mutual comparison...");
  
  try {
    // Parse HTML content into structured segments
    const leftSegments = parseHtmlIntoSegments(leftHtml);
    const rightSegments = parseHtmlIntoSegments(rightHtml);
    
    console.log(`Left document: ${leftSegments.length} segments`);
    console.log(`Right document: ${rightSegments.length} segments`);
    
    // Create mutual diff that shows all changes in both documents
    const mutualDiff = createMutualDiff(leftSegments, rightSegments);
    
    // Generate highlighted versions for both documents
    const leftDiffs = generateMutualHighlighting(mutualDiff.leftResult, 'left');
    const rightDiffs = generateMutualHighlighting(mutualDiff.rightResult, 'right');
    
    // Calculate summary statistics
    const summary = calculateMutualSummary(mutualDiff);
    
    // Generate detailed report
    const detailed = generateDetailedReport(mutualDiff);
    
    return {
      leftDiffs,
      rightDiffs,
      summary,
      detailed
    };
  } catch (error) {
    console.error("Comparison failed:", error);
    throw new Error("Failed to compare documents: " + error.message);
  }
};

// Parse HTML into meaningful segments (paragraphs, headings, lists, tables, etc.)
function parseHtmlIntoSegments(html) {
  if (!html) return [];
  
  const parser = new DOMParser();
  const doc = parser.parseFromString(html, 'text/html');
  const segments = [];
  
  // Get all block-level elements that represent meaningful content units
  const blockElements = doc.body.querySelectorAll('p, h1, h2, h3, h4, h5, h6, li, td, th, div, blockquote, pre');
  
  blockElements.forEach((element, index) => {
    const text = element.textContent?.trim();
    if (text) {
      segments.push({
        id: index,
        type: getElementType(element),
        tagName: element.tagName.toLowerCase(),
        text: text,
        html: element.outerHTML,
        styles: element.getAttribute('style') || '',
        className: element.className || '',
        parent: element.parentElement?.tagName.toLowerCase() || null,
        isTableCell: ['td', 'th'].includes(element.tagName.toLowerCase()),
        isListItem: element.tagName.toLowerCase() === 'li',
        isHeading: /^h[1-6]$/.test(element.tagName.toLowerCase())
      });
    }
  });
  
  // Also capture images and other media elements
  const mediaElements = doc.body.querySelectorAll('img, video, audio, canvas, svg');
  mediaElements.forEach((element, index) => {
    segments.push({
      id: `media_${index}`,
      type: 'media',
      tagName: element.tagName.toLowerCase(),
      text: element.alt || element.title || `[${element.tagName.toLowerCase()}]`,
      html: element.outerHTML,
      src: element.src || element.getAttribute('data-src') || '',
      isMedia: true
    });
  });
  
  return segments.sort((a, b) => {
    // Sort by document order
    const aPos = a.html ? html.indexOf(a.html) : 0;
    const bPos = b.html ? html.indexOf(b.html) : 0;
    return aPos - bPos;
  });
}

// Determine element type for better categorization
function getElementType(element) {
  const tagName = element.tagName.toLowerCase();
  
  if (/^h[1-6]$/.test(tagName)) return 'heading';
  if (tagName === 'p') return 'paragraph';
  if (tagName === 'li') return 'listitem';
  if (['td', 'th'].includes(tagName)) return 'tablecell';
  if (tagName === 'blockquote') return 'quote';
  if (tagName === 'pre') return 'preformatted';
  if (tagName === 'div') return 'block';
  
  return 'text';
}

// Create mutual diff that shows all changes in both documents
function createMutualDiff(leftSegments, rightSegments) {
  const leftResult = [];
  const rightResult = [];
  const dmp = new DiffMatchPatch();
  
  let leftIndex = 0;
  let rightIndex = 0;
  
  while (leftIndex < leftSegments.length || rightIndex < rightSegments.length) {
    const leftSegment = leftSegments[leftIndex];
    const rightSegment = rightSegments[rightIndex];
    
    if (!leftSegment) {
      // Only right segments remaining - additions
      rightResult.push({
        ...rightSegment,
        operation: 'added',
        changeType: 'structural_add',
        highlighted: true
      });
      leftResult.push({
        type: 'placeholder',
        operation: 'placeholder_add',
        text: `[Content added: ${rightSegment.text.substring(0, 50)}...]`,
        html: createPlaceholder('added', rightSegment),
        highlighted: true,
        changeType: 'structural_add'
      });
      rightIndex++;
    } else if (!rightSegment) {
      // Only left segments remaining - deletions
      leftResult.push({
        ...leftSegment,
        operation: 'removed',
        changeType: 'structural_remove',
        highlighted: true
      });
      rightResult.push({
        type: 'placeholder',
        operation: 'placeholder_remove',
        text: `[Content removed: ${leftSegment.text.substring(0, 50)}...]`,
        html: createPlaceholder('removed', leftSegment),
        highlighted: true,
        changeType: 'structural_remove'
      });
      leftIndex++;
    } else if (leftSegment.text === rightSegment.text && leftSegment.tagName === rightSegment.tagName) {
      // Identical content and structure
      leftResult.push({
        ...leftSegment,
        operation: 'unchanged',
        highlighted: false
      });
      rightResult.push({
        ...rightSegment,
        operation: 'unchanged',
        highlighted: false
      });
      leftIndex++;
      rightIndex++;
    } else {
      // Content or structure differs - check for word-level changes
      const textDiff = dmp.diff_main(leftSegment.text, rightSegment.text);
      dmp.diff_cleanupSemantic(textDiff);
      
      if (textDiff.length === 1 && textDiff[0][0] === DiffMatchPatch.DIFF_EQUAL) {
        // Same text, different structure (e.g., formatting change)
        leftResult.push({
          ...leftSegment,
          operation: 'format_changed',
          highlighted: true,
          changeType: 'formatting'
        });
        rightResult.push({
          ...rightSegment,
          operation: 'format_changed',
          highlighted: true,
          changeType: 'formatting'
        });
      } else {
        // Text content differs - create word-level highlighting
        const leftHighlighted = applyWordLevelHighlighting(leftSegment, textDiff, 'left');
        const rightHighlighted = applyWordLevelHighlighting(rightSegment, textDiff, 'right');
        
        leftResult.push({
          ...leftHighlighted,
          operation: 'modified',
          highlighted: true,
          changeType: 'content'
        });
        rightResult.push({
          ...rightHighlighted,
          operation: 'modified',
          highlighted: true,
          changeType: 'content'
        });
      }
      
      leftIndex++;
      rightIndex++;
    }
  }
  
  return { leftResult, rightResult };
}

// Apply word-level highlighting within segments
function applyWordLevelHighlighting(segment, textDiff, side) {
  const parser = new DOMParser();
  const doc = parser.parseFromString(`<div>${segment.html}</div>`, 'text/html');
  const element = doc.querySelector(segment.tagName);
  
  if (!element) return segment;
  
  // Clear existing content
  element.innerHTML = '';
  
  // Apply diff highlighting
  textDiff.forEach(([operation, text]) => {
    if (!text) return;
    
    const span = document.createElement('span');
    span.textContent = text;
    
    if (operation === DiffMatchPatch.DIFF_EQUAL) {
      // Unchanged text - no highlighting
      element.appendChild(span);
    } else if (operation === DiffMatchPatch.DIFF_INSERT) {
      // Added text - show in both documents
      span.className = 'git-inline-added';
      element.appendChild(span);
    } else if (operation === DiffMatchPatch.DIFF_DELETE) {
      // Removed text - show in both documents
      span.className = 'git-inline-removed';
      element.appendChild(span);
    }
  });
  
  return {
    ...segment,
    html: element.outerHTML,
    hasWordLevelChanges: true
  };
}

// Create placeholder for structural changes
function createPlaceholder(type, originalSegment) {
  const className = type === 'added' ? 'placeholder-added' : 'placeholder-removed';
  const icon = type === 'added' ? '➕' : '➖';
  const action = type === 'added' ? 'Added' : 'Removed';
  
  return `<div class="git-line-placeholder ${className}" style="min-height: 40px; padding: 12px; margin: 8px 0; border-radius: 6px; display: flex; align-items: center; gap: 8px; font-style: italic; opacity: 0.8;">
    <span style="font-size: 16px;">${icon}</span>
    <span style="font-weight: 600;">${action} ${originalSegment.type}:</span>
    <span style="color: #6b7280;">${originalSegment.text.substring(0, 80)}${originalSegment.text.length > 80 ? '...' : ''}</span>
  </div>`;
}

// Generate mutual highlighting for both documents
function generateMutualHighlighting(segments, side) {
  return segments.map(segment => {
    let html = segment.html;
    
    if (!segment.highlighted) {
      // Unchanged content - return as-is
      return {
        content: html,
        type: 'unchanged'
      };
    }
    
    // Apply highlighting based on operation
    switch (segment.operation) {
      case 'added':
        html = wrapWithHighlight(html, 'git-line-added');
        break;
      case 'removed':
        html = wrapWithHighlight(html, 'git-line-removed');
        break;
      case 'modified':
        html = wrapWithHighlight(html, 'git-line-modified');
        break;
      case 'format_changed':
        html = wrapWithHighlight(html, 'git-line-modified');
        break;
      case 'placeholder_add':
      case 'placeholder_remove':
        // Placeholder already has proper styling
        break;
    }
    
    return {
      content: html,
      type: segment.operation || 'modified',
      changeType: segment.changeType
    };
  });
}

// Wrap content with highlighting classes
function wrapWithHighlight(html, className) {
  const parser = new DOMParser();
  const doc = parser.parseFromString(`<div>${html}</div>`, 'text/html');
  const wrapper = doc.querySelector('div');
  
  if (wrapper && wrapper.firstElementChild) {
    wrapper.firstElementChild.classList.add(className);
    return wrapper.innerHTML;
  }
  
  return `<div class="${className}">${html}</div>`;
}

// Calculate summary statistics for mutual comparison
function calculateMutualSummary(mutualDiff) {
  const stats = {
    additions: 0,
    deletions: 0,
    modifications: 0,
    changes: 0
  };
  
  mutualDiff.rightResult.forEach(segment => {
    switch (segment.operation) {
      case 'added':
      case 'placeholder_add':
        stats.additions++;
        break;
      case 'removed':
      case 'placeholder_remove':
        stats.deletions++;
        break;
      case 'modified':
      case 'format_changed':
        stats.modifications++;
        break;
    }
  });
  
  stats.changes = stats.additions + stats.deletions + stats.modifications;
  
  return stats;
}

// Generate detailed report for analysis
function generateDetailedReport(mutualDiff) {
  const lines = [];
  const tables = [];
  const images = [];
  
  // Process each segment for detailed analysis
  mutualDiff.rightResult.forEach((segment, index) => {
    const leftSegment = mutualDiff.leftResult[index];
    
    if (segment.highlighted) {
      const lineReport = {
        v1: leftSegment ? index + 1 : null,
        v2: index + 1,
        status: getStatusLabel(segment.operation),
        diffHtml: segment.html || '',
        formatChanges: getFormatChanges(leftSegment, segment)
      };
      
      lines.push(lineReport);
      
      // Categorize by type
      if (segment.isTableCell) {
        tables.push({
          status: getStatusLabel(segment.operation),
          table: 1, // Simplified - would need more complex table tracking
          row: 1,
          col: 1,
          diffHtml: segment.html
        });
      }
      
      if (segment.isMedia) {
        images.push({
          status: getStatusLabel(segment.operation),
          index: index + 1
        });
      }
    }
  });
  
  return { lines, tables, images };
}

// Get status label for operations
function getStatusLabel(operation) {
  switch (operation) {
    case 'unchanged': return 'UNCHANGED';
    case 'added': return 'ADDED';
    case 'removed': return 'REMOVED';
    case 'modified': return 'MODIFIED';
    case 'format_changed': return 'FORMATTING-ONLY';
    default: return 'MODIFIED';
  }
}

// Detect format changes between segments
function getFormatChanges(leftSegment, rightSegment) {
  if (!leftSegment || !rightSegment) return [];
  
  const changes = [];
  
  // Compare styles
  if (leftSegment.styles !== rightSegment.styles) {
    changes.push('Style attributes changed');
  }
  
  // Compare classes
  if (leftSegment.className !== rightSegment.className) {
    changes.push('CSS classes changed');
  }
  
  // Compare tag names
  if (leftSegment.tagName !== rightSegment.tagName) {
    changes.push(`Element type changed from ${leftSegment.tagName} to ${rightSegment.tagName}`);
  }
  
  return changes;
}

// Render HTML differences for display
export const renderHtmlDifferences = (diffs) => {
  if (!diffs || diffs.length === 0) return '';
  
  return diffs.map(diff => diff.content || '').join('\n');
};

// Export for compatibility
export { compareHtmlDocuments as default };