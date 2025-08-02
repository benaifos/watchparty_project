/**
 * Input validation utilities for WatchP
 * Provides comprehensive validation for all user inputs
 */

use regex::Regex;

/// Username validation rules
pub fn validate_username(username: &str) -> Result<(), String> {
    let trimmed = username.trim();
    
    // Length check
    if trimmed.len() < 3 {
        return Err("Username must be at least 3 characters long".to_string());
    }
    if trimmed.len() > 20 {
        return Err("Username must be no more than 20 characters long".to_string());
    }
    
    // Character validation (alphanumeric, underscore, dash only)
    let username_regex = Regex::new(r"^[a-zA-Z0-9_-]+$").unwrap();
    if !username_regex.is_match(trimmed) {
        return Err("Username can only contain letters, numbers, underscores, and dashes".to_string());
    }
    
    // Must start with letter or number
    let first_char = trimmed.chars().next().unwrap();
    if !first_char.is_alphanumeric() {
        return Err("Username must start with a letter or number".to_string());
    }
    
    // Cannot end with dash or underscore
    if trimmed.ends_with('-') || trimmed.ends_with('_') {
        return Err("Username cannot end with dash or underscore".to_string());
    }
    
    // Check for prohibited words
    let prohibited_words = [
        "admin", "administrator", "moderator", "mod", "system", "bot",
        "official", "watchp", "discord", "twitch", "youtube",
        "null", "undefined", "delete", "drop", "select", "insert",
        "fuck", "shit", "bitch", "asshole", "damn", "hell",
        "sex", "porn", "nazi", "hitler", "rape"
    ];
    
    let username_lower = trimmed.to_lowercase();
    for word in prohibited_words.iter() {
        if username_lower.contains(word) {
            return Err("Username contains prohibited content".to_string());
        }
    }
    
    // Check for repeated characters (more than 3 in a row)
    let mut prev_char = '\0';
    let mut count = 0;
    for c in trimmed.chars() {
        if c == prev_char {
            count += 1;
            if count >= 3 {
                return Err("Username cannot have more than 3 consecutive identical characters".to_string());
            }
        } else {
            count = 1;
            prev_char = c;
        }
    }
    
    Ok(())
}

/// Character class validation
pub fn validate_character_class(class: &str) -> Result<(), String> {
    let trimmed = class.trim().to_lowercase();
    
    let valid_classes = [
        "wizard", "paladin", "vampire", "viking", "erika", "ibot", "xbot",
        "ezreal", "kachujin", "ganfaul", "nightshade", "warrok"
    ];
    
    if !valid_classes.contains(&trimmed.as_str()) {
        return Err(format!("Invalid character class. Valid classes: {}", 
            valid_classes.join(", ")));
    }
    
    Ok(())
}

/// Room name validation
pub fn validate_room_name(name: &str) -> Result<(), String> {
    let trimmed = name.trim();
    
    // Length check
    if trimmed.len() < 3 {
        return Err("Room name must be at least 3 characters long".to_string());
    }
    if trimmed.len() > 50 {
        return Err("Room name must be no more than 50 characters long".to_string());
    }
    
    // Allow letters, numbers, spaces, and some punctuation
    let room_regex = Regex::new(r"^[a-zA-Z0-9\s\-_.,!?()&]+$").unwrap();
    if !room_regex.is_match(trimmed) {
        return Err("Room name contains invalid characters".to_string());
    }
    
    // Check for prohibited content
    let prohibited_words = [
        "admin", "test", "delete", "drop", "hack", "exploit",
        "fuck", "shit", "bitch", "asshole", "damn",
        "sex", "porn", "nazi", "hitler", "rape"
    ];
    
    let name_lower = trimmed.to_lowercase();
    for word in prohibited_words.iter() {
        if name_lower.contains(word) {
            return Err("Room name contains prohibited content".to_string());
        }
    }
    
    Ok(())
}

/// Room description validation
pub fn validate_room_description(description: &str) -> Result<(), String> {
    let trimmed = description.trim();
    
    // Length check
    if trimmed.len() > 200 {
        return Err("Room description must be no more than 200 characters long".to_string());
    }
    
    // Allow empty description
    if trimmed.is_empty() {
        return Ok(());
    }
    
    // Check for HTML/script injection attempts
    let dangerous_patterns = [
        "<script", "</script>", "javascript:", "data:", "vbscript:",
        "<iframe", "<object", "<embed", "<link", "<meta",
        "onload=", "onclick=", "onerror=", "onmouseover="
    ];
    
    let desc_lower = trimmed.to_lowercase();
    for pattern in dangerous_patterns.iter() {
        if desc_lower.contains(pattern) {
            return Err("Room description contains potentially dangerous content".to_string());
        }
    }
    
    Ok(())
}

/// Chat message validation
pub fn validate_chat_message(message: &str) -> Result<(), String> {
    let trimmed = message.trim();
    
    // Length check
    if trimmed.is_empty() {
        return Err("Message cannot be empty".to_string());
    }
    if trimmed.len() > 500 {
        return Err("Message must be no more than 500 characters long".to_string());
    }
    
    // Check for spam (repeated characters)
    let mut char_counts = std::collections::HashMap::new();
    for c in trimmed.chars() {
        if !c.is_whitespace() {
            *char_counts.entry(c).or_insert(0) += 1;
        }
    }
    
    let total_chars: usize = char_counts.values().sum();
    for (_, count) in char_counts.iter() {
        if *count as f64 / total_chars as f64 > 0.7 {
            return Err("Message appears to be spam (too many repeated characters)".to_string());
        }
    }
    
    // Check for all caps (if longer than 10 chars)
    if trimmed.len() > 10 {
        let uppercase_count = trimmed.chars().filter(|c| c.is_uppercase()).count();
        let letter_count = trimmed.chars().filter(|c| c.is_alphabetic()).count();
        
        if letter_count > 0 && uppercase_count as f64 / letter_count as f64 > 0.8 {
            return Err("Please don't use excessive capital letters".to_string());
        }
    }
    
    // Check for prohibited content
    let prohibited_words = [
        "fuck", "shit", "bitch", "asshole", "cunt", "nigger", "faggot",
        "retard", "cancer", "kill yourself", "kys", "nazi", "hitler"
    ];
    
    let message_lower = trimmed.to_lowercase();
    for word in prohibited_words.iter() {
        if message_lower.contains(word) {
            return Err("Message contains prohibited language".to_string());
        }
    }
    
    // Check for links/URLs (require moderation)
    let url_regex = Regex::new(r"https?://|www\.|\.com|\.org|\.net|\.tv").unwrap();
    if url_regex.is_match(&message_lower) {
        return Err("URLs must be approved by moderators".to_string());
    }
    
    Ok(())
}

/// Stream URL validation
pub fn validate_stream_url(url: &str) -> Result<(), String> {
    let trimmed = url.trim();
    
    if trimmed.is_empty() {
        return Ok(()); // Empty URL is allowed (removes stream)
    }
    
    // Must be HTTPS
    if !trimmed.starts_with("https://") {
        return Err("Stream URL must use HTTPS".to_string());
    }
    
    // Check allowed domains
    let allowed_domains = [
        "twitch.tv", "www.twitch.tv",
        "youtube.com", "www.youtube.com", "youtu.be",
        "vimeo.com", "www.vimeo.com",
        "dailymotion.com", "www.dailymotion.com"
    ];
    
    let mut is_valid_domain = false;
    for domain in allowed_domains.iter() {
        if trimmed.contains(domain) {
            is_valid_domain = true;
            break;
        }
    }
    
    if !is_valid_domain {
        return Err("Stream URL must be from a supported platform (Twitch, YouTube, Vimeo, Dailymotion)".to_string());
    }
    
    // Length check
    if trimmed.len() > 500 {
        return Err("Stream URL is too long".to_string());
    }
    
    Ok(())
}



/// Sanitize HTML content (for descriptions, messages, etc.)
pub fn sanitize_html(content: &str) -> String {
    // Remove HTML tags and dangerous content
    let html_regex = Regex::new(r"<[^>]*>").unwrap();
    let mut sanitized = html_regex.replace_all(content, "").to_string();
    
    // Remove potentially dangerous sequences
    let dangerous_patterns = [
        ("javascript:", ""),
        ("data:", ""),
        ("vbscript:", ""),
        ("onload=", ""),
        ("onclick=", ""),
        ("onerror=", ""),
        ("onmouseover=", "")
    ];
    
    for (pattern, replacement) in dangerous_patterns.iter() {
        sanitized = sanitized.replace(pattern, replacement);
    }
    
    // Limit length and trim
    if sanitized.len() > 1000 {
        sanitized.truncate(1000);
    }
    
    sanitized.trim().to_string()
}


#[cfg(test)]
mod tests {
    use super::*;
    
    #[test]
    fn test_username_validation() {
        // Valid usernames
        assert!(validate_username("player123").is_ok());
        assert!(validate_username("cool_gamer").is_ok());
        assert!(validate_username("pro-player").is_ok());
        
        // Invalid usernames
        assert!(validate_username("ab").is_err()); // Too short
        assert!(validate_username("a".repeat(25).as_str()).is_err()); // Too long
        assert!(validate_username("_invalid").is_err()); // Starts with underscore
        assert!(validate_username("invalid-").is_err()); // Ends with dash
        assert!(validate_username("admin").is_err()); // Prohibited word
        assert!(validate_username("player@123").is_err()); // Invalid character
    }
    
    #[test]
    fn test_chat_message_validation() {
        // Valid messages
        assert!(validate_chat_message("Hello world!").is_ok());
        assert!(validate_chat_message("Nice game everyone 🎮").is_ok());
        
        // Invalid messages
        assert!(validate_chat_message("").is_err()); // Empty
        assert!(validate_chat_message(&"a".repeat(501)).is_err()); // Too long
        assert!(validate_chat_message("AAAAAAAAAAAA").is_err()); // Spam
        assert!(validate_chat_message("Check out https://evil.com").is_err()); // URL
    }
    
    #[test]
    fn test_stream_url_validation() {
        // Valid URLs
        assert!(validate_stream_url("").is_ok()); // Empty is OK
        assert!(validate_stream_url("https://www.twitch.tv/streamer").is_ok());
        assert!(validate_stream_url("https://youtube.com/watch?v=123").is_ok());
        
        // Invalid URLs
        assert!(validate_stream_url("http://twitch.tv/streamer").is_err()); // Not HTTPS
        assert!(validate_stream_url("https://evil.com/stream").is_err()); // Invalid domain
    }
}