import { useState, useCallback } from 'react'
import { useApp } from '../AppContext'

export function MaterialInventory() {
  const { state, dispatch } = useApp()
  const [editing, setEditing] = useState(false)
  const [newItem, setNewItem] = useState('')

  const removeMaterial = useCallback((mat: string) => {
    dispatch({ type: 'SET_MATERIALS', materials: state.materials.filter((m) => m !== mat) })
  }, [state.materials, dispatch])

  const addMaterial = useCallback(() => {
    const trimmed = newItem.trim().toLowerCase()
    if (trimmed && !state.materials.includes(trimmed)) {
      dispatch({ type: 'SET_MATERIALS', materials: [...state.materials, trimmed] })
    }
    setNewItem('')
  }, [newItem, state.materials, dispatch])

  return (
    <div className="material-inventory">
      <div className="panel-header">
        <span className="panel-title">Materials</span>
        <button className="btn btn-ghost btn-sm" onClick={() => setEditing(!editing)}>
          {editing ? 'Done' : 'Edit'}
        </button>
      </div>
      <div className="material-chips">
        {state.materials.map((mat) => (
          <span key={mat} className="chip">
            {mat}
            {editing && (
              <button className="chip-remove" onClick={() => removeMaterial(mat)}>×</button>
            )}
          </span>
        ))}
        {editing && (
          <div className="chip-add">
            <input
              className="chip-input"
              value={newItem}
              onChange={(e) => setNewItem(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && addMaterial()}
              placeholder="add item…"
            />
            <button className="btn btn-ghost btn-sm" onClick={addMaterial}>+</button>
          </div>
        )}
      </div>
    </div>
  )
}
