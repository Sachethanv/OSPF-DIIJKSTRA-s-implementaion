import React from 'react';
import { Handle, Position } from '@xyflow/react';

export default function CustomNode({ data, id, selected }) {
  const isStart = data.isStart;
  const isTarget = data.isTarget;
  const isVisited = data.isVisited;
  const isPath = data.isPath;
  const distance = data.distance;

  let classes = 'custom-node';
  if (isStart) classes += ' start-node';
  else if (isTarget) classes += ' target-node';
  
  if (isPath) classes += ' path';
  else if (isVisited) classes += ' visited';

  const handleStyle = {
    background: 'var(--primary)',
    width: '8px',
    height: '8px',
    border: '2px solid var(--bg-dark)'
  };

  return (
    <div className={classes} onDoubleClick={() => data.onDoubleClick && data.onDoubleClick(id)}>
      <Handle type="target" position={Position.Top} id="t-top" style={handleStyle} />
      <Handle type="target" position={Position.Left} id="t-left" style={handleStyle} />
      <Handle type="source" position={Position.Right} id="s-right" style={handleStyle} />
      <Handle type="source" position={Position.Bottom} id="s-bottom" style={handleStyle} />
      
      {selected && (
        <button 
          className="node-delete-btn"
          onClick={(e) => {
            e.stopPropagation();
            if(data.onDeleteNode) data.onDeleteNode(id);
          }}
        >
          Delete Node
        </button>
      )}

      {distance !== undefined && (
        <div className="node-distance">
          {distance === Infinity ? '∞' : distance}
        </div>
      )}
      <div>{data.label || id}</div>
    </div>
  );
}
