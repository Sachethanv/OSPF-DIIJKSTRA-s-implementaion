import React, { useState, useEffect, useRef } from 'react';
import { BaseEdge, EdgeLabelRenderer, getBezierPath } from '@xyflow/react';

export default function CustomEdge({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  style = {},
  markerEnd,
  label,
  data
}) {
  const [edgePath, labelX, labelY] = getBezierPath({
    sourceX,
    sourceY,
    sourcePosition,
    targetPosition,
    targetX,
    targetY,
  });

  const [isEditing, setIsEditing] = useState(false);
  const [val, setVal] = useState(label);
  const inputRef = useRef(null);

  useEffect(() => {
    setVal(label);
  }, [label]);

  useEffect(() => {
    if (isEditing && inputRef.current) {
      inputRef.current.focus();
    }
  }, [isEditing]);

  const handleSave = () => {
    setIsEditing(false);
    if (data?.onWeightChange) {
      data.onWeightChange(id, val || '1');
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter') handleSave();
    if (e.key === 'Escape') {
      setVal(label);
      setIsEditing(false);
    }
    // Delete edge on backspace if value is completely empty maybe? 
    // We will just let users click a delete button or use backspace when not editing.
  };

  return (
    <>
      <BaseEdge path={edgePath} markerEnd={markerEnd} style={style} id={id} />
      <EdgeLabelRenderer>
        <div
          style={{
            position: 'absolute',
            transform: `translate(-50%, -50%) translate(${labelX}px,${labelY}px)`,
            pointerEvents: 'all',
          }}
          className="edge-label-container"
          onClick={(e) => {
             e.stopPropagation();
             if (!isEditing) setIsEditing(true);
          }}
        >
          {isEditing ? (
            <input
              ref={inputRef}
              type="number"
              value={val}
              onChange={(e) => setVal(e.target.value)}
              onBlur={handleSave}
              onKeyDown={handleKeyDown}
              className="edge-inline-input"
              style={{ width: '40px', textAlign: 'center' }}
            />
          ) : (
            <div>{label}</div>
          )}
        </div>
      </EdgeLabelRenderer>
    </>
  );
}
