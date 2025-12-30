// ===== DATA MODELS =====

// MemberRecord data structure and validation
class MemberRecord {
    constructor(index, fullName, installment1 = null, installment2 = null, installment3 = null) {
        this.index = index;
        this.fullName = fullName;
        this.installment1 = installment1;
        this.installment2 = installment2;
        this.installment3 = installment3;
    }
    
    // Validate member record data
    static validate(data) {
        if (!data || typeof data !== 'object') {
            return { valid: false, error: 'Invalid data object' };
        }
        
        if (!data.index || typeof data.index !== 'string') {
            return { valid: false, error: 'Index must be a non-empty string' };
        }
        
        if (!data.fullName || typeof data.fullName !== 'string' || data.fullName.trim().length === 0) {
            return { valid: false, error: 'Full name must be a non-empty string' };
        }
        
        // Validate installments (must be null or positive numbers)
        const installments = [data.installment1, data.installment2, data.installment3];
        for (let i = 0; i < installments.length; i++) {
            const installment = installments[i];
            if (installment !== null && (typeof installment !== 'number' || installment < 0)) {
                return { valid: false, error: `Installment ${i + 1} must be null or a positive number` };
            }
        }
        
        return { valid: true };
    }
    
    // Create from plain object
    static fromObject(obj) {
        const validation = MemberRecord.validate(obj);
        if (!validation.valid) {
            throw new Error(validation.error);
        }
        
        return new MemberRecord(
            obj.index,
            obj.fullName.trim(),
            obj.installment1,
            obj.installment2,
            obj.installment3
        );
    }
    
    // Convert to plain object for storage
    toObject() {
        return {
            index: this.index,
            fullName: this.fullName,
            installment1: this.installment1,
            installment2: this.installment2,
            installment3: this.installment3
        };
    }
    
    // Update specific installment by adding to existing amount
    updateInstallment(installmentNumber, amount) {
        if (installmentNumber < 1 || installmentNumber > 3) {
            throw new Error('Installment number must be 1, 2, or 3');
        }
        
        if (amount !== null && (typeof amount !== 'number' || amount < 0)) {
            throw new Error('Amount must be null or a positive number');
        }
        
        // Add to existing amount instead of replacing it
        const currentAmount = this[`installment${installmentNumber}`] || 0;
        this[`installment${installmentNumber}`] = currentAmount + amount;
    }
    
    // Set specific installment amount (used for initial parsing)
    setInstallment(installmentNumber, amount) {
        if (installmentNumber < 1 || installmentNumber > 3) {
            throw new Error('Installment number must be 1, 2, or 3');
        }
        
        if (amount !== null && (typeof amount !== 'number' || amount < 0)) {
            throw new Error('Amount must be null or a positive number');
        }
        
        // Replace the amount (used when parsing initial member lists)
        this[`installment${installmentNumber}`] = amount;
    }
}

// ===== DATA PERSISTENCE =====

// DataManager for localStorage operations
class DataManager {
    constructor() {
        this.storageKey = 'chamaMembers';
    }
    
    // Save members to localStorage
    saveMembers(members) {
        try {
            const data = members.map(member => member.toObject());
            localStorage.setItem(this.storageKey, JSON.stringify(data));
            return true;
        } catch (error) {
            console.error('Failed to save members:', error);
            return false;
        }
    }
    
    // Load members from localStorage
    loadMembers() {
        try {
            const data = localStorage.getItem(this.storageKey);
            if (!data) {
                return [];
            }
            
            const parsed = JSON.parse(data);
            return parsed.map(obj => MemberRecord.fromObject(obj));
        } catch (error) {
            console.error('Failed to load members:', error);
            return [];
        }
    }
    
    // Add a new member
    addMember(member) {
        const members = this.loadMembers();
        members.push(member);
        return this.saveMembers(members);
    }
    
    // Update existing member
    updateMember(index, updatedMember) {
        const members = this.loadMembers();
        const memberIndex = members.findIndex(m => m.index === index);
        
        if (memberIndex === -1) {
            return false;
        }
        
        members[memberIndex] = updatedMember;
        return this.saveMembers(members);
    }
    
    // Clear all data
    clearAll() {
        try {
            localStorage.removeItem(this.storageKey);
            return true;
        } catch (error) {
            console.error('Failed to clear data:', error);
            return false;
        }
    }
}

// ===== TEXT PARSING =====

// TextParser for parsing member lists
class TextParser {
    constructor() {
        this.indexPattern = /^(\d{3})\./;
        this.emojiPatterns = {
            installment1: /✅(\d+)/,
            installment2: /☑️(\d+)/,
            installment3: /✔️(\d+)/
        };
        this.unpaidPattern = /____/g;
    }
    
    // Parse a complete member list text
    parseMembers(text) {
        if (!text || typeof text !== 'string') {
            return [];
        }
        
        const lines = text.split('\n').filter(line => line.trim().length > 0);
        const members = [];
        
        for (const line of lines) {
            try {
                const member = this.parseLine(line);
                if (member) {
                    members.push(member);
                }
            } catch (error) {
                console.warn('Failed to parse line:', line, error);
            }
        }
        
        return members;
    }
    
    // Parse a single line into a MemberRecord
    parseLine(line) {
        if (!line || typeof line !== 'string') {
            return null;
        }
        
        const trimmedLine = line.trim();
        
        // Extract index
        const indexMatch = trimmedLine.match(this.indexPattern);
        if (!indexMatch) {
            return null;
        }
        
        const index = indexMatch[1];
        
        // Find the name (between index and first emoji or amount)
        let nameEndIndex = trimmedLine.length;
        
        // Look for emojis to find where name ends
        const emojiPositions = [];
        for (const [key, pattern] of Object.entries(this.emojiPatterns)) {
            const match = trimmedLine.match(pattern);
            if (match) {
                emojiPositions.push(trimmedLine.indexOf(match[0]));
            }
        }
        
        // Also look for ____ patterns
        const unpaidMatches = [...trimmedLine.matchAll(this.unpaidPattern)];
        for (const match of unpaidMatches) {
            emojiPositions.push(match.index);
        }
        
        if (emojiPositions.length > 0) {
            nameEndIndex = Math.min(...emojiPositions);
        }
        
        // Extract name (remove index prefix and trim)
        const nameWithIndex = trimmedLine.substring(0, nameEndIndex);
        const name = nameWithIndex.replace(this.indexPattern, '').trim();
        
        if (!name) {
            return null;
        }
        
        // Extract installment amounts
        const installment1 = this.extractAmount(trimmedLine, this.emojiPatterns.installment1);
        const installment2 = this.extractAmount(trimmedLine, this.emojiPatterns.installment2);
        const installment3 = this.extractAmount(trimmedLine, this.emojiPatterns.installment3);
        
        return new MemberRecord(index, name, installment1, installment2, installment3);
    }
    
    // Extract amount from emoji pattern
    extractAmount(line, pattern) {
        const match = line.match(pattern);
        if (match && match[1]) {
            const amount = parseInt(match[1], 10);
            return isNaN(amount) ? null : amount;
        }
        return null;
    }
    
    // Validate if text looks like a member list
    isValidMemberList(text) {
        if (!text || typeof text !== 'string') {
            return false;
        }
        
        const lines = text.split('\n').filter(line => line.trim().length > 0);
        if (lines.length === 0) {
            return false;
        }
        
        // Check if at least one line has the expected format
        return lines.some(line => this.indexPattern.test(line.trim()));
    }
}

// ===== M-PESA PROCESSING =====

// MPesaParser for parsing M-Pesa SMS messages
class MPesaParser {
    constructor() {
        // Common M-Pesa message patterns
        this.patterns = [
            // Standard M-Pesa format: "Confirmed. Ksh200.00 received from ALICE DOE 254712345678 on 12/1/24 at 10:30 AM"
            /confirmed\.\s*ksh?(\d+(?:\.\d{2})?)\s+received\s+from\s+([A-Z\s]+)\s+\d+/i,
            
            // Alternative format: "You have received Ksh 200 from ALICE DOE (254712345678)"
            /you\s+have\s+received\s+ksh?\s*(\d+(?:\.\d{2})?)\s+from\s+([A-Z\s]+)/i,
            
            // Another format: "Ksh200 received from ALICE DOE"
            /ksh?(\d+(?:\.\d{2})?)\s+received\s+from\s+([A-Z\s]+)/i,
            
            // Simple format: "ALICE DOE sent you Ksh200"
            /([A-Z\s]+)\s+sent\s+you\s+ksh?(\d+(?:\.\d{2})?)/i
        ];
    }
    
    // Parse M-Pesa message to extract sender name and amount
    parseMessage(message) {
        if (!message || typeof message !== 'string') {
            return null;
        }
        
        const cleanMessage = message.trim();
        
        for (const pattern of this.patterns) {
            const match = cleanMessage.match(pattern);
            if (match) {
                let amount, senderName;
                
                // Handle different capture group orders
                if (pattern.source.includes('sent\\s+you')) {
                    // Pattern: "ALICE DOE sent you Ksh200"
                    senderName = match[1];
                    amount = match[2];
                } else {
                    // Pattern: "Ksh200 received from ALICE DOE"
                    amount = match[1];
                    senderName = match[2];
                }
                
                if (senderName && amount) {
                    const parsedAmount = parseFloat(amount);
                    if (!isNaN(parsedAmount) && parsedAmount > 0) {
                        return {
                            senderName: this.cleanName(senderName),
                            amount: Math.round(parsedAmount) // Round to nearest whole number
                        };
                    }
                }
            }
        }
        
        return null;
    }
    
    // Clean and normalize sender name
    cleanName(name) {
        if (!name) return '';
        
        return name
            .trim()
            .replace(/\s+/g, ' ') // Replace multiple spaces with single space
            .toLowerCase()
            .split(' ')
            .map(word => word.charAt(0).toUpperCase() + word.slice(1)) // Title case
            .join(' ');
    }
    
    // Check if message looks like an M-Pesa message
    isValidMPesaMessage(message) {
        if (!message || typeof message !== 'string') {
            return false;
        }
        
        const lowerMessage = message.toLowerCase();
        
        // Look for M-Pesa keywords
        const mpesaKeywords = ['ksh', 'received', 'confirmed', 'sent', 'mpesa', 'm-pesa'];
        const hasKeyword = mpesaKeywords.some(keyword => lowerMessage.includes(keyword));
        
        // Look for amount pattern
        const hasAmount = /ksh?\s*\d+/i.test(message);
        
        return hasKeyword && hasAmount;
    }
}

// ===== NAME MATCHING =====

// NameMatcher for fuzzy name matching
class NameMatcher {
    constructor() {
        this.minMatchingComponents = 2;
    }
    
    // Find matching member by name
    findMatchingMember(senderName, members) {
        if (!senderName || !members || members.length === 0) {
            return null;
        }
        
        const senderComponents = this.normalizeAndSplit(senderName);
        
        for (const member of members) {
            if (this.isMatch(senderComponents, member.fullName)) {
                return member;
            }
        }
        
        return null;
    }
    
    // Check if sender name matches member name
    isMatch(senderComponents, memberName) {
        if (!memberName) return false;
        
        const memberComponents = this.normalizeAndSplit(memberName);
        
        // Count matching components (case-insensitive)
        let matchingComponents = 0;
        
        for (const senderComponent of senderComponents) {
            for (const memberComponent of memberComponents) {
                if (this.componentsMatch(senderComponent, memberComponent)) {
                    matchingComponents++;
                    break; // Don't count the same member component twice
                }
            }
        }
        
        return matchingComponents >= this.minMatchingComponents;
    }
    
    // Normalize name and split into components
    normalizeAndSplit(name) {
        if (!name) return [];
        
        return name
            .trim()
            .toLowerCase()
            .replace(/[^\w\s]/g, '') // Remove special characters
            .split(/\s+/)
            .filter(component => component.length > 0);
    }
    
    // Check if two name components match
    componentsMatch(component1, component2) {
        if (!component1 || !component2) return false;
        
        // Exact match
        if (component1 === component2) return true;
        
        // Check if one is a substring of the other (for longer names)
        if (component1.length >= 3 && component2.length >= 3) {
            return component1.includes(component2) || component2.includes(component1);
        }
        
        return false;
    }
}

// ===== OUTPUT FORMATTING =====

// OutputFormatter for perfect WhatsApp alignment
class OutputFormatter {
    constructor() {
        this.emojis = {
            1: '✅',
            2: '☑️', 
            3: '✔️'
        };
        this.unpaidPlaceholder = '____';
    }
    
    // Format members for WhatsApp with perfect alignment
    formatMembers(members) {
        if (!members || members.length === 0) {
            return 'No members to display';
        }
        
        // Calculate the maximum name length including index
        let maxNameLength = 0;
        for (const member of members) {
            const fullNameWithIndex = `${member.index}.${member.fullName}`;
            maxNameLength = Math.max(maxNameLength, fullNameWithIndex.length);
        }
        
        // Calculate maximum width needed for each installment column
        let maxInst1Width = 0;
        let maxInst2Width = 0;
        let maxInst3Width = 0;
        
        for (const member of members) {
            const inst1 = this.formatInstallment(member.installment1, 1);
            const inst2 = this.formatInstallment(member.installment2, 2);
            const inst3 = this.formatInstallment(member.installment3, 3);
            
            maxInst1Width = Math.max(maxInst1Width, inst1.length);
            maxInst2Width = Math.max(maxInst2Width, inst2.length);
            maxInst3Width = Math.max(maxInst3Width, inst3.length);
        }
        
        // Add consistent spacing between columns
        const nameColumnWidth = maxNameLength + 2; // +2 for spacing
        const inst1ColumnWidth = maxInst1Width + 1; // +1 for spacing
        const inst2ColumnWidth = maxInst2Width + 1; // +1 for spacing
        // inst3 doesn't need extra spacing as it's the last column
        
        // Format each member with calculated column positions
        const formattedLines = members.map(member => {
            // Create name with index
            const nameWithIndex = `${member.index}.${member.fullName}`;
            
            // Pad name to fixed width
            const paddedName = nameWithIndex.padEnd(nameColumnWidth);
            
            // Format installments
            const inst1 = this.formatInstallment(member.installment1, 1);
            const inst2 = this.formatInstallment(member.installment2, 2);
            const inst3 = this.formatInstallment(member.installment3, 3);
            
            // Pad each installment to its calculated column width
            const paddedInst1 = inst1.padEnd(inst1ColumnWidth);
            const paddedInst2 = inst2.padEnd(inst2ColumnWidth);
            const paddedInst3 = inst3; // Last column doesn't need padding
            
            return `${paddedName}${paddedInst1}${paddedInst2}${paddedInst3}`;
        });
        
        return formattedLines.join('\n');
    }
    
    // Format individual installment (emoji + amount or ____)
    formatInstallment(amount, installmentNumber) {
        if (amount === null || amount === undefined) {
            return this.unpaidPlaceholder;
        }
        
        const emoji = this.emojis[installmentNumber] || '';
        return `${emoji}${amount}`;
    }
    
    // Validate that all rows have identical length and columns align
    validateAlignment(formattedText) {
        const lines = formattedText.split('\n').filter(line => line.length > 0);
        
        if (lines.length === 0) {
            return { valid: true, lengths: [] };
        }
        
        const lengths = lines.map(line => line.length);
        const firstLength = lengths[0];
        const allSameLength = lengths.every(length => length === firstLength);
        
        // Check column positions
        const columnPositions = [];
        for (const line of lines) {
            const positions = {
                inst1: line.indexOf('✅') !== -1 ? line.indexOf('✅') : line.indexOf('____'),
                inst2: line.indexOf('☑️') !== -1 ? line.indexOf('☑️') : line.lastIndexOf('____'),
                inst3: line.indexOf('✔️') !== -1 ? line.indexOf('✔️') : line.lastIndexOf('____')
            };
            columnPositions.push(positions);
        }
        
        // Check if all columns start at the same positions
        const firstPositions = columnPositions[0];
        const columnsAligned = columnPositions.every(pos => 
            pos.inst1 === firstPositions.inst1 && 
            pos.inst2 === firstPositions.inst2 && 
            pos.inst3 === firstPositions.inst3
        );
        
        return {
            valid: allSameLength && columnsAligned,
            lengths: lengths,
            expectedLength: firstLength,
            columnsAligned: columnsAligned,
            columnPositions: firstPositions,
            issues: allSameLength ? [] : lengths.map((len, idx) => ({ line: idx + 1, length: len }))
        };
    }
}

// ===== CLIPBOARD FUNCTIONALITY =====

// ClipboardManager for copy functionality
class ClipboardManager {
    constructor() {
        this.fallbackTextArea = null;
    }
    
    // Copy text to clipboard using modern API or fallback
    async copyText(text) {
        if (!text) {
            throw new Error('No text to copy');
        }
        
        // Try modern clipboard API first
        if (navigator.clipboard && window.isSecureContext) {
            try {
                await navigator.clipboard.writeText(text);
                return { success: true, method: 'modern' };
            } catch (error) {
                console.warn('Modern clipboard API failed, trying fallback:', error);
            }
        }
        
        // Fallback method
        try {
            const success = this.copyTextFallback(text);
            return { success, method: 'fallback' };
        } catch (error) {
            throw new Error('Failed to copy text: ' + error.message);
        }
    }
    
    // Fallback copy method using temporary textarea
    copyTextFallback(text) {
        // Create temporary textarea
        const textArea = document.createElement('textarea');
        textArea.value = text;
        textArea.style.position = 'fixed';
        textArea.style.left = '-999999px';
        textArea.style.top = '-999999px';
        document.body.appendChild(textArea);
        
        try {
            // Select and copy
            textArea.focus();
            textArea.select();
            
            const successful = document.execCommand('copy');
            if (!successful) {
                throw new Error('execCommand copy failed');
            }
            
            return true;
        } finally {
            // Clean up
            document.body.removeChild(textArea);
        }
    }
    
    // Show text selection as alternative
    showTextSelection(text) {
        // Create modal or overlay with selectable text
        const modal = document.createElement('div');
        modal.style.cssText = `
            position: fixed;
            top: 0;
            left: 0;
            width: 100%;
            height: 100%;
            background: rgba(0,0,0,0.8);
            display: flex;
            align-items: center;
            justify-content: center;
            z-index: 1000;
        `;
        
        const content = document.createElement('div');
        content.style.cssText = `
            background: white;
            padding: 20px;
            border-radius: 8px;
            max-width: 90%;
            max-height: 90%;
            overflow: auto;
        `;
        
        const title = document.createElement('h3');
        title.textContent = 'Select and copy the text below:';
        title.style.marginBottom = '10px';
        
        const textArea = document.createElement('textarea');
        textArea.value = text;
        textArea.style.cssText = `
            width: 100%;
            height: 300px;
            font-family: 'Courier New', monospace;
            font-size: 12px;
            border: 1px solid #ccc;
            padding: 10px;
        `;
        textArea.readOnly = true;
        
        const closeBtn = document.createElement('button');
        closeBtn.textContent = 'Close';
        closeBtn.style.cssText = `
            margin-top: 10px;
            padding: 8px 16px;
            background: #3498db;
            color: white;
            border: none;
            border-radius: 4px;
            cursor: pointer;
        `;
        
        closeBtn.onclick = () => document.body.removeChild(modal);
        modal.onclick = (e) => {
            if (e.target === modal) document.body.removeChild(modal);
        };
        
        content.appendChild(title);
        content.appendChild(textArea);
        content.appendChild(closeBtn);
        modal.appendChild(content);
        document.body.appendChild(modal);
        
        // Select all text
        textArea.select();
        textArea.focus();
    }
}

// ===== APPLICATION CONTROLLER =====

// Main application controller
class ChamaTracker {
    constructor() {
        this.dataManager = new DataManager();
        this.textParser = new TextParser();
        this.mpesaParser = new MPesaParser();
        this.nameMatcher = new NameMatcher();
        this.outputFormatter = new OutputFormatter();
        this.clipboardManager = new ClipboardManager();
        
        this.elements = {};
        this.initialized = false;
    }
    
    // Initialize the application
    initialize() {
        if (this.initialized) return;
        
        // Cache DOM elements
        this.elements = {
            memberListInput: document.getElementById('memberListInput'),
            parseListBtn: document.getElementById('parseListBtn'),
            mpesa1: document.getElementById('mpesa1'),
            mpesa2: document.getElementById('mpesa2'),
            mpesa3: document.getElementById('mpesa3'),
            formattedOutput: document.getElementById('formattedOutput'),
            copyBtn: document.getElementById('copyBtn'),
            copyFeedback: document.getElementById('copyFeedback')
        };
        
        // Set up event listeners
        this.setupEventListeners();
        
        // Load existing data
        this.loadAndDisplayData();
        
        this.initialized = true;
        console.log('Chama Contribution Tracker initialized');
    }
    
    // Set up all event listeners
    setupEventListeners() {
        // Parse list button
        if (this.elements.parseListBtn) {
            this.elements.parseListBtn.addEventListener('click', () => this.handleParseList());
        }
        
        // M-Pesa update buttons
        const mpesaButtons = document.querySelectorAll('[data-installment]');
        mpesaButtons.forEach(btn => {
            btn.addEventListener('click', (e) => this.handleMpesaUpdate(e));
        });
        
        // Copy button
        if (this.elements.copyBtn) {
            this.elements.copyBtn.addEventListener('click', () => this.handleCopy());
        }
    }
    
    // Handle parse list action
    handleParseList() {
        const input = this.elements.memberListInput;
        const text = input.value.trim();
        
        if (!text) {
            this.showFeedback('Please paste a member list first', 'error');
            return;
        }
        
        if (!this.textParser.isValidMemberList(text)) {
            this.showFeedback('Invalid member list format. Please check your input.', 'error');
            return;
        }
        
        try {
            const members = this.textParser.parseMembers(text);
            
            if (members.length === 0) {
                this.showFeedback('No valid members found in the input', 'error');
                return;
            }
            
            // Save to localStorage
            const success = this.dataManager.saveMembers(members);
            
            if (success) {
                this.updateDisplay(members);
                this.showFeedback(`Successfully parsed ${members.length} members`, 'success');
                input.value = ''; // Clear input
            } else {
                this.showFeedback('Failed to save member data', 'error');
            }
            
        } catch (error) {
            console.error('Error parsing member list:', error);
            this.showFeedback('Error parsing member list', 'error');
        }
    }
    
    // Handle M-Pesa update
    handleMpesaUpdate(event) {
        const installment = parseInt(event.target.dataset.installment);
        const input = this.elements[`mpesa${installment}`];
        const text = input.value.trim();
        
        if (!text) {
            this.showFeedback('Please paste an M-Pesa message first', 'error');
            return;
        }
        
        if (!this.mpesaParser.isValidMPesaMessage(text)) {
            this.showFeedback('Invalid M-Pesa message format', 'error');
            return;
        }
        
        try {
            const parsed = this.mpesaParser.parseMessage(text);
            
            if (!parsed) {
                this.showFeedback('Could not extract sender name and amount from message', 'error');
                return;
            }
            
            const { senderName, amount } = parsed;
            const members = this.dataManager.loadMembers();
            
            // Try to find matching member
            const matchingMember = this.nameMatcher.findMatchingMember(senderName, members);
            
            if (matchingMember) {
                // Update existing member
                matchingMember.updateInstallment(installment, amount);
                const success = this.dataManager.updateMember(matchingMember.index, matchingMember);
                
                if (success) {
                    this.updateDisplay(this.dataManager.loadMembers());
                    this.showFeedback(`Added Ksh${amount} to ${matchingMember.fullName} - Installment ${installment}`, 'success');
                    input.value = ''; // Clear input
                } else {
                    this.showFeedback('Failed to save member update', 'error');
                }
            } else {
                // No matching member found - ask user if they want to add new member
                const shouldAdd = confirm(`No matching member found for "${senderName}". Add as new member?`);
                
                if (shouldAdd) {
                    // Generate new index
                    const nextIndex = this.generateNextIndex(members);
                    const newMember = new MemberRecord(nextIndex, senderName);
                    newMember.updateInstallment(installment, amount);
                    
                    const success = this.dataManager.addMember(newMember);
                    
                    if (success) {
                        this.updateDisplay(this.dataManager.loadMembers());
                        this.showFeedback(`Added new member: ${senderName} - Installment ${installment}: Ksh${amount}`, 'success');
                        input.value = ''; // Clear input
                    } else {
                        this.showFeedback('Failed to add new member', 'error');
                    }
                }
            }
            
        } catch (error) {
            console.error('Error processing M-Pesa message:', error);
            this.showFeedback('Error processing M-Pesa message', 'error');
        }
    }
    
    // Handle copy action
    async handleCopy() {
        const output = this.elements.formattedOutput;
        const text = output.textContent;
        
        if (!text || text.includes('No data to display') || text.includes('Error')) {
            this.showFeedback('No data to copy. Please add member data first.', 'error');
            return;
        }
        
        try {
            const result = await this.clipboardManager.copyText(text);
            
            if (result.success) {
                this.showFeedback(`Copied to clipboard! (${result.method} method)`, 'success');
            } else {
                // Show text selection as fallback
                this.clipboardManager.showTextSelection(text);
                this.showFeedback('Please select and copy the text manually.', 'error');
            }
            
        } catch (error) {
            console.error('Copy failed:', error);
            
            // Show text selection as last resort
            this.clipboardManager.showTextSelection(text);
            this.showFeedback('Copy failed. Please select and copy the text manually.', 'error');
        }
    }
    
    // Load and display existing data
    loadAndDisplayData() {
        try {
            const members = this.dataManager.loadMembers();
            console.log('Loaded members:', members);
            
            if (members.length > 0) {
                this.updateDisplay(members);
            }
        } catch (error) {
            console.error('Error loading data:', error);
            this.showFeedback('Error loading saved data', 'error');
        }
    }
    
    // Update display with formatted member data
    updateDisplay(members) {
        const output = this.elements.formattedOutput;
        if (!output) return;
        
        if (!members || members.length === 0) {
            output.textContent = 'No data to display. Please paste a member list above.';
            return;
        }
        
        try {
            const formattedText = this.outputFormatter.formatMembers(members);
            output.textContent = formattedText;
            
            // Validate alignment for debugging
            const validation = this.outputFormatter.validateAlignment(formattedText);
            if (!validation.valid) {
                console.warn('Alignment validation failed:', validation);
            } else {
                console.log('Perfect alignment achieved! All rows have length:', validation.expectedLength);
            }
            
        } catch (error) {
            console.error('Error formatting output:', error);
            output.textContent = 'Error formatting member data';
        }
    }
    
    // Show user feedback
    showFeedback(message, type) {
        const feedback = this.elements.copyFeedback;
        if (feedback) {
            feedback.textContent = message;
            feedback.className = `feedback ${type}`;
            
            // Hide after 3 seconds
            setTimeout(() => {
                feedback.style.opacity = '0';
            }, 3000);
        }
    }
    
    // Generate next index for new members
    generateNextIndex(members) {
        if (!members || members.length === 0) {
            return '001';
        }
        
        // Find the highest index number
        let maxIndex = 0;
        for (const member of members) {
            const indexNum = parseInt(member.index, 10);
            if (!isNaN(indexNum) && indexNum > maxIndex) {
                maxIndex = indexNum;
            }
        }
        
        // Return next index with zero padding
        const nextIndex = maxIndex + 1;
        return nextIndex.toString().padStart(3, '0');
    }
}

// ===== APPLICATION INITIALIZATION =====

// Global application instance
const chamaTracker = new ChamaTracker();

// Initialize when DOM is ready
document.addEventListener('DOMContentLoaded', function() {
    console.log('Chama Contribution Tracker loading...');
    chamaTracker.initialize();
});