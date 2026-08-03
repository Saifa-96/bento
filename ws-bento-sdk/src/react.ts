import { useRef, useState, useEffect, type RefObject } from 'react'
import { connect, WindowMessenger, type RemoteProxy, type Connection } from 'penpal'
import type { BentoChildMethods, BentoParentMethods, BentoDoc } from './index.js'

export type BentoConnectState = 'idle' | 'connecting' | 'connected' | 'error'

interface UseBentoOptions {
  allowedOrigins: string[]
  onDocChange?: (doc: BentoDoc) => void
  onConnectError?: (err: Error) => void
}

interface UseBentoResult {
  iframeRef: RefObject<HTMLIFrameElement | null>
  bentoApi: RemoteProxy<BentoChildMethods> | null
  connectState: BentoConnectState
  handleLoad: () => void
}

/**
 * Connect a parent window to a bento/slides iframe via penpal.
 * Returns a ref for the iframe element, the remote API once connected, and an
 * onLoad handler to pass to the iframe.
 */
export function useBento({ allowedOrigins, onDocChange, onConnectError }: UseBentoOptions): UseBentoResult {
  const iframeRef = useRef<HTMLIFrameElement>(null)
  const [bentoApi, setBentoApi] = useState<RemoteProxy<BentoChildMethods> | null>(null)
  const [connectState, setConnectState] = useState<BentoConnectState>('idle')
  const connectionRef = useRef<Connection<BentoChildMethods> | null>(null)

  // Assign during render so the penpal callback always sees the latest value
  // without recreating the connection.
  const onDocChangeRef = useRef(onDocChange)
  onDocChangeRef.current = onDocChange

  const onConnectErrorRef = useRef(onConnectError)
  onConnectErrorRef.current = onConnectError

  useEffect(() => {
    return () => {
      connectionRef.current?.destroy()
      connectionRef.current = null
    }
  }, [])

  const handleLoad = () => {
    // Tear down any previous connection before starting a new one.
    connectionRef.current?.destroy()
    connectionRef.current = null
    setBentoApi(null)
    setConnectState('idle')

    const iframe = iframeRef.current
    if (!iframe?.contentWindow) return

    setConnectState('connecting')

    const messenger = new WindowMessenger({
      remoteWindow: iframe.contentWindow,
      allowedOrigins,
    })

    const parentMethods: BentoParentMethods = {
      onDocChange: (doc) => onDocChangeRef.current?.(doc),
    }

    const connection = connect<BentoChildMethods>({
      messenger,
      methods: parentMethods,
    })

    connectionRef.current = connection

    connection.promise.then((child) => {
      setBentoApi(child)
      setConnectState('connected')
    }).catch((err: unknown) => {
      setConnectState('error')
      onConnectErrorRef.current?.(err instanceof Error ? err : new Error(String(err)))
    })
  }

  return { iframeRef, bentoApi, connectState, handleLoad }
}
