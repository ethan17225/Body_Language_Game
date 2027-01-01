import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  computeSquareCrop,
  formatCameraError,
  isFrontFacingLabel,
  pickNextVideoDevice,
} from './cameraCapture.ts'

describe('cameraCapture', () => {
  it('computes centered square crop rectangles for landscape, portrait, and square frames', () => {
    assert.deepEqual(computeSquareCrop(1280, 720), { sx: 280, sy: 0, side: 720 })
    assert.deepEqual(computeSquareCrop(720, 1280), { sx: 0, sy: 280, side: 720 })
    assert.deepEqual(computeSquareCrop(640, 640), { sx: 0, sy: 0, side: 640 })
    assert.equal(computeSquareCrop(0, 720), null)
    assert.equal(computeSquareCrop(1280, -10), null)
    assert.equal(computeSquareCrop(Number.NaN, 480), null)
  })

  it('detects front and rear camera labels while leaving generic webcam names ambiguous', () => {
    assert.equal(isFrontFacingLabel('FaceTime HD Camera'), true)
    assert.equal(isFrontFacingLabel('Front Camera (user)'), true)
    assert.equal(isFrontFacingLabel('Back Ultra Wide Camera'), false)
    assert.equal(isFrontFacingLabel('Rear Camera'), false)
    assert.equal(isFrontFacingLabel('Logitech Brio 4K'), null)
    assert.equal(isFrontFacingLabel(''), null)
  })

  it('cycles through multiple video devices cleanly', () => {
    const devices = [
      { deviceId: 'cam-front', label: 'Front Camera' },
      { deviceId: 'cam-back', label: 'Back Camera' },
    ]
    assert.equal(pickNextVideoDevice([], null), null)
    assert.equal(pickNextVideoDevice([devices[0]], 'cam-front'), null)
    assert.deepEqual(pickNextVideoDevice(devices, 'cam-front'), devices[1])
    assert.deepEqual(pickNextVideoDevice(devices, 'cam-back'), devices[0])
    assert.deepEqual(pickNextVideoDevice(devices, 'unknown'), devices[1])
  })

  it('formats common MediaDevices errors with clear guidance', () => {
    const denied = new Error('Permission denied')
    denied.name = 'NotAllowedError'
    assert.match(formatCameraError(denied), /permission was denied/i)

    const missing = new Error('Requested device not found')
    missing.name = 'NotFoundError'
    assert.match(formatCameraError(missing), /no camera was found/i)

    const busy = new Error('Could not start video source')
    busy.name = 'NotReadableError'
    assert.match(formatCameraError(busy), /busy in another app/i)

    assert.match(formatCameraError(new Error('Custom failure')), /Custom failure/)
  })
})
