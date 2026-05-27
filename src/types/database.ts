export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type GameStatus = 'waiting' | 'active' | 'finished'

export type Database = {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string
          username: string
          avatar_url: string | null
          games_played: number
          wins: number
          losses: number
          created_at: string
          updated_at: string
        }
        Insert: {
          id: string
          username: string
          avatar_url?: string | null
          games_played?: number
          wins?: number
          losses?: number
          created_at?: string
          updated_at?: string
        }
        Update: {
          username?: string
          avatar_url?: string | null
          games_played?: number
          wins?: number
          losses?: number
          updated_at?: string
        }
        Relationships: []
      }
      games: {
        Row: {
          id: string
          name: string
          status: GameStatus
          is_public: boolean
          invite_code: string | null
          max_players: number
          wins_needed: number
          bot_count: number
          created_by: string
          created_at: string
          started_at: string | null
          finished_at: string | null
          game_state: Json | null
        }
        Insert: {
          id?: string
          name: string
          status?: GameStatus
          is_public?: boolean
          invite_code?: string | null
          max_players?: number
          wins_needed?: number
          bot_count?: number
          created_by: string
          created_at?: string
          started_at?: string | null
          finished_at?: string | null
          game_state?: Json | null
        }
        Update: {
          name?: string
          status?: GameStatus
          is_public?: boolean
          invite_code?: string | null
          max_players?: number
          wins_needed?: number
          bot_count?: number
          started_at?: string | null
          finished_at?: string | null
          game_state?: Json | null
        }
        Relationships: []
      }
      game_players: {
        Row: {
          id: string
          game_id: string
          user_id: string
          is_ready: boolean
          seat_order: number | null
          joined_at: string
        }
        Insert: {
          id?: string
          game_id: string
          user_id: string
          is_ready?: boolean
          seat_order?: number | null
          joined_at?: string
        }
        Update: {
          is_ready?: boolean
          seat_order?: number | null
        }
        Relationships: []
      }
      game_actions: {
        Row: {
          id: string
          game_id: string
          player_id: string | null
          action_type: string
          payload: Json
          seq: number
          created_at: string
        }
        Insert: {
          id?: string
          game_id: string
          player_id?: string | null
          action_type: string
          payload?: Json
          seq: number
          created_at?: string
        }
        Update: {
          payload?: Json
        }
        Relationships: []
      }
    }
    Views: { [_ in never]: never }
    Functions: { [_ in never]: never }
    Enums: { [_ in never]: never }
    CompositeTypes: { [_ in never]: never }
  }
}

export type Profile = Database['public']['Tables']['profiles']['Row']
export type Game = Database['public']['Tables']['games']['Row']
export type GamePlayer = Database['public']['Tables']['game_players']['Row']

export type GameWithPlayers = Game & {
  profiles: Profile
  game_players: (GamePlayer & { profiles: Profile })[]
}
