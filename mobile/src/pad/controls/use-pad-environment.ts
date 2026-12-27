import { useEffect, useState } from 'react'
import { AccessibilityInfo, AppState, Keyboard } from 'react-native'

export function useForeground(): boolean {
  const [foreground, setForeground] = useState(AppState.currentState !== 'background')
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (next) =>
      setForeground(next === 'active')
    )
    return () => subscription.remove()
  }, [])
  return foreground
}

export function useReduceMotion(): boolean {
  const [reduce, setReduce] = useState(false)
  useEffect(() => {
    void AccessibilityInfo.isReduceMotionEnabled().then(setReduce, () => {})
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduce)
    return () => subscription.remove()
  }, [])
  return reduce
}

export function useKeyboardShown(): boolean {
  const [shown, setShown] = useState(false)
  useEffect(() => {
    const subscriptions = [
      Keyboard.addListener('keyboardDidShow', () => setShown(true)),
      Keyboard.addListener('keyboardDidHide', () => setShown(false))
    ]
    return () => subscriptions.forEach((subscription) => subscription.remove())
  }, [])
  return shown
}
