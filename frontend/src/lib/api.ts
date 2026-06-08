const API_BASE_URL = typeof window !== 'undefined'
  ? (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000/api/v1')
  : 'http://localhost:8000/api/v1';

class ApiService {
  private static getHeaders(isMultipart = false): HeadersInit {
    const headers: HeadersInit = {};
    if (!isMultipart) {
      headers['Content-Type'] = 'application/json';
    }
    const token = typeof window !== 'undefined' ? localStorage.getItem('nexus_token') : null;
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }
    return headers;
  }

  // --- Auth APIs ---
  static async register(email: string, password: string, fullName: string) {
    const res = await fetch(`${API_BASE_URL}/auth/register`, {
      method: 'POST',
      headers: this.getHeaders(),
      body: JSON.stringify({ email, password, full_name: fullName, role: 'user' })
    });
    if (!res.ok) throw new Error(await res.text());
    return res.json();
  }

  static async login(email: string, password: string) {
    // OAuth2 password form expects x-www-form-urlencoded
    const formData = new URLSearchParams();
    formData.append('username', email);
    formData.append('password', password);

    const res = await fetch(`${API_BASE_URL}/auth/login`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: formData.toString()
    });
    if (!res.ok) throw new Error(await res.text());
    const data = await res.json();
    if (typeof window !== 'undefined') {
      localStorage.setItem('nexus_token', data.access_token);
    }
    return data;
  }

  static logout() {
    if (typeof window !== 'undefined') {
      localStorage.removeItem('nexus_token');
    }
  }

  static async getMe() {
    const res = await fetch(`${API_BASE_URL}/auth/me`, {
      method: 'GET',
      headers: this.getHeaders()
    });
    if (!res.ok) throw new Error('Unauthorized');
    return res.json();
  }

  // --- Chat APIs ---
  static async getChats() {
    const res = await fetch(`${API_BASE_URL}/chat`, {
      headers: this.getHeaders()
    });
    return res.json();
  }

  static async getChatDetail(chatId: string) {
    const res = await fetch(`${API_BASE_URL}/chat/${chatId}`, {
      headers: this.getHeaders()
    });
    return res.json();
  }

  static async createChat(title: string) {
    const res = await fetch(`${API_BASE_URL}/chat`, {
      method: 'POST',
      headers: this.getHeaders(),
      body: JSON.stringify({ title })
    });
    return res.json();
  }

  static async deleteChat(chatId: string) {
    const res = await fetch(`${API_BASE_URL}/chat/${chatId}`, {
      method: 'DELETE',
      headers: this.getHeaders()
    });
    return res.json();
  }

  static async updateChatTitle(chatId: string, title: string) {
    const res = await fetch(`${API_BASE_URL}/chat/${chatId}`, {
      method: 'PUT',
      headers: this.getHeaders(),
      body: JSON.stringify({ title })
    });
    if (!res.ok) throw new Error(await res.text());
    return res.json();
  }

  // --- Document / RAG APIs ---
  static async getDocuments() {
    const res = await fetch(`${API_BASE_URL}/documents`, {
      headers: this.getHeaders()
    });
    return res.json();
  }

  static async uploadDocument(file: File) {
    const formData = new FormData();
    formData.append('file', file);
    
    const res = await fetch(`${API_BASE_URL}/documents`, {
      method: 'POST',
      headers: this.getHeaders(true),
      body: formData
    });
    if (!res.ok) throw new Error(await res.text());
    return res.json();
  }

  static async deleteDocument(docId: string) {
    const res = await fetch(`${API_BASE_URL}/documents/${docId}`, {
      method: 'DELETE',
      headers: this.getHeaders()
    });
    return res.json();
  }

  // --- Memory APIs ---
  static async getMemories() {
    const res = await fetch(`${API_BASE_URL}/memory`, {
      headers: this.getHeaders()
    });
    return res.json();
  }

  static async addMemory(factText: string) {
    const res = await fetch(`${API_BASE_URL}/memory`, {
      method: 'POST',
      headers: this.getHeaders(),
      body: JSON.stringify({ fact_text: factText })
    });
    return res.json();
  }

  static async deleteMemory(memoryId: string) {
    const res = await fetch(`${API_BASE_URL}/memory/${memoryId}`, {
      method: 'DELETE',
      headers: this.getHeaders()
    });
    return res.json();
  }

  // --- Streaming Fetch helper ---
  static async streamPost(
    endpoint: string,
    body: any,
    onChunk: (data: any) => void
  ) {
    const token = typeof window !== 'undefined' ? localStorage.getItem('nexus_token') : null;
    const response = await fetch(`${API_BASE_URL}${endpoint}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { 'Authorization': `Bearer ${token}` } : {})
      },
      body: JSON.stringify(body)
    });

    if (!response.ok) throw new Error(await response.text());
    
    const reader = response.body?.getReader();
    if (!reader) return;

    const decoder = new TextDecoder();
    let buffer = '';

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');

      for (let i = 0; i < lines.length - 1; i++) {
        const line = lines[i].trim();
        if (line.startsWith('data: ')) {
          const rawData = line.substring(6).trim();
          if (rawData === '[DONE]') {
            onChunk({ done: true });
            continue;
          }
          try {
            const parsed = JSON.parse(rawData);
            onChunk(parsed);
          } catch (e) {
            // Partial JSON
          }
        }
      }
      buffer = lines[lines.length - 1];
    }
  }
}

export default ApiService;
export { API_BASE_URL };
