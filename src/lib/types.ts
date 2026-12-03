export type Participant = {
  id: string
  name: string
  detail: string
  studentId: string
  key: string
}

export type Prize = {
  id: string
  name: string
  slots: number
}

export type Winner = {
  id: string
  participantId: string
  name: string
  studentId: string
  key: string
  prizeId: string
  prizeName: string
  session: number
  at: string
}

export type SessionRoster = {
  index: number
  label: string
  participants: Participant[]
}

export type RaffleState = {
  title: string
  formUrl: string
  sheetUrl: string
  autoSync: boolean
  sound: boolean
  repeatWinners: boolean
  session: number
  rosters: SessionRoster[]
  prizes: Prize[]
  participants: Participant[]
  winners: Winner[]
  dismissed: string[]
  usingSample: boolean
}

export type PersonRow = {
  name: string
  detail: string
  studentId: string
}

export type ImportResult = {
  added: number
  merged: number
  skipped: number
}
