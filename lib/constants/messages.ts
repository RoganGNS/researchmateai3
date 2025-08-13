// File: /lib/constants/messages.ts

/**
 * Supported languages
 */
export type SupportedLanguage = 'en' | 'zh-CN';

/**
 * Message path type for type safety
 */
export type MessagePath = 
  // Common messages
  | 'COMMON.LOADING'
  | 'COMMON.ERROR'
  | 'COMMON.SUCCESS'
  | 'COMMON.RETRY'
  | 'COMMON.CANCEL'
  | 'COMMON.SAVE'
  | 'COMMON.DELETE'
  | 'COMMON.EDIT'
  | 'COMMON.CREATE'
  | 'COMMON.CONFIRM'
  | 'COMMON.BACK'
  | 'COMMON.NEXT'
  | 'COMMON.CLOSE'
  | 'COMMON.SUBMIT'
  // Project messages
  | 'PROJECTS.LOAD_ERROR'
  | 'PROJECTS.CREATE_ERROR'
  | 'PROJECTS.UPDATE_ERROR'
  | 'PROJECTS.DELETE_ERROR'
  | 'PROJECTS.CREATE_SUCCESS'
  | 'PROJECTS.UPDATE_SUCCESS'
  | 'PROJECTS.DELETE_SUCCESS'
  | 'PROJECTS.EMPTY_STATE'
  | 'PROJECTS.CREATE_PROMPT'
  | 'PROJECTS.DELETE_CONFIRM'
  | 'PROJECTS.VALIDATION.NAME_REQUIRED'
  | 'PROJECTS.VALIDATION.NAME_TOO_SHORT'
  | 'PROJECTS.VALIDATION.NAME_TOO_LONG'
  | 'PROJECTS.VALIDATION.NAME_INVALID'
  | 'PROJECTS.VALIDATION.DUPLICATE_NAME'
  // Auth messages
  | 'AUTH.LOGIN_ERROR'
  | 'AUTH.LOGOUT_ERROR'
  | 'AUTH.SESSION_EXPIRED'
  | 'AUTH.UNAUTHORIZED'
  | 'AUTH.FORBIDDEN'
  | 'AUTH.LOGIN_SUCCESS'
  | 'AUTH.LOGOUT_SUCCESS'
  | 'AUTH.VALIDATION.EMAIL_REQUIRED'
  | 'AUTH.VALIDATION.EMAIL_INVALID'
  | 'AUTH.VALIDATION.PASSWORD_REQUIRED'
  | 'AUTH.VALIDATION.PASSWORD_TOO_SHORT'
  // Network messages
  | 'NETWORK.OFFLINE'
  | 'NETWORK.TIMEOUT'
  | 'NETWORK.SERVER_ERROR'
  | 'NETWORK.RATE_LIMITED'
  // Form messages
  | 'FORM.UNSAVED_CHANGES'
  | 'FORM.VALIDATION_ERROR'
  | 'FORM.SUBMISSION_ERROR';

/**
 * Message template type
 */
type MessageTemplate = string;

/**
 * Messages structure
 */
type Messages = {
  COMMON: {
    LOADING: MessageTemplate;
    ERROR: MessageTemplate;
    SUCCESS: MessageTemplate;
    RETRY: MessageTemplate;
    CANCEL: MessageTemplate;
    SAVE: MessageTemplate;
    DELETE: MessageTemplate;
    EDIT: MessageTemplate;
    CREATE: MessageTemplate;
    CONFIRM: MessageTemplate;
    BACK: MessageTemplate;
    NEXT: MessageTemplate;
    CLOSE: MessageTemplate;
    SUBMIT: MessageTemplate;
  };
  PROJECTS: {
    LOAD_ERROR: MessageTemplate;
    CREATE_ERROR: MessageTemplate;
    UPDATE_ERROR: MessageTemplate;
    DELETE_ERROR: MessageTemplate;
    CREATE_SUCCESS: MessageTemplate;
    UPDATE_SUCCESS: MessageTemplate;
    DELETE_SUCCESS: MessageTemplate;
    EMPTY_STATE: MessageTemplate;
    CREATE_PROMPT: MessageTemplate;
    DELETE_CONFIRM: MessageTemplate;
    VALIDATION: {
      NAME_REQUIRED: MessageTemplate;
      NAME_TOO_SHORT: MessageTemplate;
      NAME_TOO_LONG: MessageTemplate;
      NAME_INVALID: MessageTemplate;
      DUPLICATE_NAME: MessageTemplate;
    };
  };
  AUTH: {
    LOGIN_ERROR: MessageTemplate;
    LOGOUT_ERROR: MessageTemplate;
    SESSION_EXPIRED: MessageTemplate;
    UNAUTHORIZED: MessageTemplate;
    FORBIDDEN: MessageTemplate;
    LOGIN_SUCCESS: MessageTemplate;
    LOGOUT_SUCCESS: MessageTemplate;
    VALIDATION: {
      EMAIL_REQUIRED: MessageTemplate;
      EMAIL_INVALID: MessageTemplate;
      PASSWORD_REQUIRED: MessageTemplate;
      PASSWORD_TOO_SHORT: MessageTemplate;
    };
  };
  NETWORK: {
    OFFLINE: MessageTemplate;
    TIMEOUT: MessageTemplate;
    SERVER_ERROR: MessageTemplate;
    RATE_LIMITED: MessageTemplate;
  };
  FORM: {
    UNSAVED_CHANGES: MessageTemplate;
    VALIDATION_ERROR: MessageTemplate;
    SUBMISSION_ERROR: MessageTemplate;
  };
};

/**
 * Language context for server-side rendering
 */
interface LanguageContext {
  language: SupportedLanguage;
}

/**
 * Thread-safe language management using context
 */
class LanguageManager {
  private defaultLanguage: SupportedLanguage = 'en';
  
  /**
   * Create a language context
   */
  createContext(language: SupportedLanguage): LanguageContext {
    if (!UI_MESSAGES[language]) {
      console.warn(`Language ${language} not supported, falling back to '${this.defaultLanguage}'`);
      return { language: this.defaultLanguage };
    }
    return { language };
  }
  
  /**
   * Get message with context
   */
  getMessage(path: MessagePath, context: LanguageContext): string {
    const messages = UI_MESSAGES[context.language];
    
    const keys = path.split('.');
    let current: any = messages;
    
    for (const key of keys) {
      if (current && typeof current === 'object' && key in current) {
        current = current[key];
      } else {
        // Log warning in development
        if (process.env.NODE_ENV === 'development') {
          console.warn(`Message not found: ${path} in language: ${context.language}`);
        }
        
        // Try fallback to default language
        if (context.language !== this.defaultLanguage) {
          return this.getMessage(path, { language: this.defaultLanguage });
        }
        
        return path; // Return path if message not found
      }
    }
    
    return typeof current === 'string' ? current : path;
  }
  
  /**
   * Get formatted message with context
   */
  getFormattedMessage(
    path: MessagePath,
    variables: Record<string, string | number>,
    context: LanguageContext
  ): string {
    const message = this.getMessage(path, context);
    return formatMessage(message, variables);
  }
}

// Export singleton instance
export const languageManager = new LanguageManager();

/**
 * Centralized UI messages for internationalization and consistency
 * All user-facing text should be defined here
 */
export const UI_MESSAGES: Record<SupportedLanguage, Messages> = {
  en: {
    // Common messages
    COMMON: {
      LOADING: 'Loading...',
      ERROR: 'An error occurred',
      SUCCESS: 'Operation completed successfully',
      RETRY: 'Please try again',
      CANCEL: 'Cancel',
      SAVE: 'Save',
      DELETE: 'Delete',
      EDIT: 'Edit',
      CREATE: 'Create',
      CONFIRM: 'Confirm',
      BACK: 'Back',
      NEXT: 'Next',
      CLOSE: 'Close',
      SUBMIT: 'Submit',
    },
    
    // Project-related messages
    PROJECTS: {
      LOAD_ERROR: 'Failed to load projects. Please try again.',
      CREATE_ERROR: 'Failed to create project. Please try again.',
      UPDATE_ERROR: 'Failed to update project. Please try again.',
      DELETE_ERROR: 'Failed to delete project. Please try again.',
      
      CREATE_SUCCESS: 'Project created successfully!',
      UPDATE_SUCCESS: 'Project updated successfully!',
      DELETE_SUCCESS: 'Project deleted successfully!',
      
      EMPTY_STATE: 'No projects found. Create your first project to get started.',
      CREATE_PROMPT: 'Enter project name',
      DELETE_CONFIRM: 'Are you sure you want to delete {name}? This action cannot be undone.',
      
      VALIDATION: {
        NAME_REQUIRED: 'Project name is required',
        NAME_TOO_SHORT: 'Project name must be at least {min} characters',
        NAME_TOO_LONG: 'Project name cannot exceed {max} characters',
        NAME_INVALID: 'Project name contains invalid characters',
        DUPLICATE_NAME: 'A project with this name already exists',
      },
    },
    
    // Authentication messages
    AUTH: {
      LOGIN_ERROR: 'Failed to log in. Please check your credentials.',
      LOGOUT_ERROR: 'Failed to log out. Please try again.',
      SESSION_EXPIRED: 'Your session has expired. Please log in again.',
      UNAUTHORIZED: 'You are not authorized to perform this action.',
      FORBIDDEN: 'Access denied.',
      
      LOGIN_SUCCESS: 'Welcome back!',
      LOGOUT_SUCCESS: 'You have been logged out successfully.',
      
      VALIDATION: {
        EMAIL_REQUIRED: 'Email is required',
        EMAIL_INVALID: 'Please enter a valid email address',
        PASSWORD_REQUIRED: 'Password is required',
        PASSWORD_TOO_SHORT: 'Password must be at least {min} characters',
      },
    },
    
    // Network/API messages
    NETWORK: {
      OFFLINE: 'You appear to be offline. Please check your connection.',
      TIMEOUT: 'Request timed out. Please try again.',
      SERVER_ERROR: 'Server error. Please try again later.',
      RATE_LIMITED: 'Too many requests. Please wait a moment before trying again.',
    },
    
    // Form messages
    FORM: {
      UNSAVED_CHANGES: 'You have unsaved changes. Are you sure you want to leave?',
      VALIDATION_ERROR: 'Please fix the errors below',
      SUBMISSION_ERROR: 'Failed to submit form. Please try again.',
    },
  },
  
  'zh-CN': {
    // Common messages
    COMMON: {
      LOADING: '加载中...',
      ERROR: '发生错误',
      SUCCESS: '操作成功',
      RETRY: '请重试',
      CANCEL: '取消',
      SAVE: '保存',
      DELETE: '删除',
      EDIT: '编辑',
      CREATE: '创建',
      CONFIRM: '确认',
      BACK: '返回',
      NEXT: '下一步',
      CLOSE: '关闭',
      SUBMIT: '提交',
    },
    
    // Project-related messages
    PROJECTS: {
      LOAD_ERROR: '加载项目失败，请重试。',
      CREATE_ERROR: '创建项目失败，请重试。',
      UPDATE_ERROR: '更新项目失败，请重试。',
      DELETE_ERROR: '删除项目失败，请重试。',
      
      CREATE_SUCCESS: '项目创建成功！',
      UPDATE_SUCCESS: '项目更新成功！',
      DELETE_SUCCESS: '项目删除成功！',
      
      EMPTY_STATE: '没有找到项目。创建您的第一个项目开始使用。',
      CREATE_PROMPT: '输入项目名称',
      DELETE_CONFIRM: '确定要删除 {name} 吗？此操作无法撤销。',
      
      VALIDATION: {
        NAME_REQUIRED: '项目名称是必填项',
        NAME_TOO_SHORT: '项目名称至少需要 {min} 个字符',
        NAME_TOO_LONG: '项目名称不能超过 {max} 个字符',
        NAME_INVALID: '项目名称包含无效字符',
        DUPLICATE_NAME: '已存在同名项目',
      },
    },
    
    // Authentication messages
    AUTH: {
      LOGIN_ERROR: '登录失败，请检查您的凭据。',
      LOGOUT_ERROR: '登出失败，请重试。',
      SESSION_EXPIRED: '您的会话已过期，请重新登录。',
      UNAUTHORIZED: '您无权执行此操作。',
      FORBIDDEN: '访问被拒绝。',
      
      LOGIN_SUCCESS: '欢迎回来！',
      LOGOUT_SUCCESS: '您已成功登出。',
      
      VALIDATION: {
        EMAIL_REQUIRED: '邮箱是必填项',
        EMAIL_INVALID: '请输入有效的邮箱地址',
        PASSWORD_REQUIRED: '密码是必填项',
        PASSWORD_TOO_SHORT: '密码至少需要 {min} 个字符',
      },
    },
    
    // Network/API messages
    NETWORK: {
      OFFLINE: '您似乎处于离线状态，请检查网络连接。',
      TIMEOUT: '请求超时，请重试。',
      SERVER_ERROR: '服务器错误，请稍后重试。',
      RATE_LIMITED: '请求过于频繁，请稍后再试。',
    },
    
    // Form messages
    FORM: {
      UNSAVED_CHANGES: '您有未保存的更改，确定要离开吗？',
      VALIDATION_ERROR: '请修正以下错误',
      SUBMISSION_ERROR: '提交表单失败，请重试。',
    },
  },
} as const;

// Client-side convenience functions (maintain backward compatibility)
let currentLanguage: SupportedLanguage = 'en';

/**
 * Set the current language (client-side only)
 * @deprecated Use languageManager.createContext() for SSR support
 */
export function setLanguage(lang: SupportedLanguage): void {
  if (UI_MESSAGES[lang]) {
    currentLanguage = lang;
  } else {
    console.warn(`Language ${lang} not supported, falling back to 'en'`);
    currentLanguage = 'en';
  }
}

/**
 * Get the current language (client-side only)
 * @deprecated Use languageManager.createContext() for SSR support
 */
export function getLanguage(): SupportedLanguage {
  return currentLanguage;
}

/**
 * Type-safe message getter (client-side only)
 * @deprecated Use languageManager.getMessage() for SSR support
 */
export function getMessage(path: MessagePath, lang?: SupportedLanguage): string {
  const context = languageManager.createContext(lang || currentLanguage);
  return languageManager.getMessage(path, context);
}

/**
 * Format message with variables
 * Supports simple variable replacement and basic formatting
 * 
 * @example
 * ```ts
 * formatMessage('Project name must be at least {min} characters', { min: 3 })
 * // 'Project name must be at least 3 characters'
 * 
 * formatMessage('Welcome {name|uppercase}!', { name: 'john' })
 * // 'Welcome JOHN!'
 * ```
 */
export function formatMessage(
  template: string, 
  variables: Record<string, string | number>
): string {
  return template.replace(/\{(\w+)(?:\|(\w+))?\}/g, (match, key, modifier) => {
    const value = String(variables[key] ?? match);
    
    // Apply modifiers
    switch (modifier) {
      case 'uppercase':
        return value.toUpperCase();
      case 'lowercase':
        return value.toLowerCase();
      case 'capitalize':
        return value.charAt(0).toUpperCase() + value.slice(1).toLowerCase();
      default:
        return value;
    }
  });
}

/**
 * Get a formatted message with type safety (client-side only)
 * @deprecated Use languageManager.getFormattedMessage() for SSR support
 */
export function getFormattedMessage(
  path: MessagePath,
  variables?: Record<string, string | number>,
  lang?: SupportedLanguage
): string {
  const message = getMessage(path, lang);
  return variables ? formatMessage(message, variables) : message;
}