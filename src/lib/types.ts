export type Participant = {
  id: string
  name: string
  detail: string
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
  key: string
  prizeId: string
  prizeName: string
  at: string
}

export type RaffleState = {
  title: string
  formUrl: string
  sheetUrl: string
  autoSync: boolean
  sound: boolean
  prizes: Prize[]
  participants: Participant[]
  winners: Winner[]
  dismissed: string[]
  usingSample: boolean
}

export type PersonRow = {
  name: string
  detail: string
}

export type ImportResult = {
  added: number
  merged: number
}
