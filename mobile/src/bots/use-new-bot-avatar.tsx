import { useState } from 'react'
import {
  botAvatarForHost,
  isBotMascotId,
  mascotAvatar,
  randomMascotAvatar
} from '../../../src/shared/bot-avatar'
import { mobileBotAvatarSource } from './host-bot-row-facts'
import { NewBotPicture } from './MobileNewBotPickers'

/** New bot's picture, shown and sent as the chosen computer takes it; `proposed` is a seed's mascot. */
export function useNewBotAvatar(
  name: string,
  proposed: string | undefined,
  takesNewMascots: boolean
) {
  const [picked, setAvatar] = useState(() =>
    proposed && isBotMascotId(proposed) ? mascotAvatar(proposed) : randomMascotAvatar(null)
  )
  const avatar = botAvatarForHost(picked, takesNewMascots)
  return {
    avatar,
    takesNewMascots,
    setAvatar,
    reset: () => setAvatar(randomMascotAvatar(null)),
    view: (
      <NewBotPicture
        avatar={mobileBotAvatarSource({ name, avatar })}
        onShuffle={() => setAvatar(randomMascotAvatar(avatar, Math.random, takesNewMascots))}
      />
    )
  }
}
