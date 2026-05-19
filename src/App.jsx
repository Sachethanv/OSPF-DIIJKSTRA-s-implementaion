import React, { useState, useCallback, useRef, useEffect } from 'react';
import {
  ReactFlow,
  useNodesState,
  useEdgesState,
  addEdge,
  Background,
  Controls,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { v4 as uuidv4 } from 'uuid';
import CustomNode from './CustomNode';
import CustomEdge from './CustomEdge';
import { runDijkstra, getShortestPath } from './dijkstra';
import { Play, RotateCcw, Activity, Plus, List, Network, Wifi, WifiOff } from 'lucide-react';

const nodeTypes = { custom: CustomNode };
const edgeTypes = { custom: CustomEdge };

const initialNodes = [
  { id: 'HUB', type: 'custom', position: { x: 400, y: 150 }, data: { label: 'HUB_ORIGIN', distance: Infinity } },
  { id: 'PHONE1', type: 'custom', position: { x: 250, y: 300 }, data: { label: 'Phone 1', distance: Infinity } },
  { id: 'PHONE2', type: 'custom', position: { x: 550, y: 300 }, data: { label: 'Phone 2', distance: Infinity } },
];

const initialEdges = [
  { id: 'e-HUB-PHONE1', source: 'HUB', target: 'PHONE1', type: 'custom', label: '10', data: {} },
  { id: 'e-HUB-PHONE2', source: 'HUB', target: 'PHONE2', type: 'custom', label: '5', data: {} },
  { id: 'e-PHONE1-PHONE2', source: 'PHONE1', target: 'PHONE2', type: 'custom', label: '2', data: {} },
];

export default function App() {
  const [nodes, setNodes, onNodesChange] = useNodesState(initialNodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState(initialEdges);
  
  const [startNode, setStartNode] = useState('HUB');
  const [targetNode, setTargetNode] = useState('PHONE1');
  
  const [isRunning, setIsRunning] = useState(false);
  const [animationStep, setAnimationStep] = useState(0);
  const [steps, setSteps] = useState([]);
  const [path, setPath] = useState([]);
  
  // Real-world OSPF Live Mode
  const [isLiveMode, setIsLiveMode] = useState(false);
  const [wsUrl, setWsUrl] = useState('ws://localhost:8080');
  const [connectionStatus, setConnectionStatus] = useState('Disconnected');
  const wsRef = useRef(null);

  // Execution Log state
  const [logs, setLogs] = useState([]);
  const logsEndRef = useRef(null);

  const reactFlowWrapper = useRef(null);

  const handleNodeDoubleClick = useCallback((id) => {
    if (startNode === id) setStartNode(null);
    else if (targetNode === id) setTargetNode(null);
    else if (!startNode) setStartNode(id);
    else if (!targetNode) setTargetNode(id);
    else setStartNode(id);
  }, [startNode, targetNode]);

  const handleWeightChange = useCallback((id, newWeight) => {
    setEdges(eds => eds.map(e => {
      if (e.id === id) {
        return { ...e, label: newWeight };
      }
      return e;
    }));
  }, [setEdges]);

  const handleDeleteNode = useCallback((id) => {
    setNodes(nds => nds.filter(n => n.id !== id));
    setEdges(eds => eds.filter(e => e.source !== id && e.target !== id));
    if (startNode === id) setStartNode(null);
    if (targetNode === id) setTargetNode(null);
  }, [setNodes, setEdges, startNode, targetNode]);

  const handleAddNodeBtn = () => {
    const id = uuidv4().substring(0, 4).toUpperCase();
    const newNode = {
      id,
      type: 'custom',
      position: { x: Math.random() * 200 + 100, y: Math.random() * 200 + 100 },
      data: { 
        label: id, 
        distance: Infinity, 
        onDoubleClick: handleNodeDoubleClick,
        onDeleteNode: handleDeleteNode
      },
    };
    setNodes((nds) => nds.concat(newNode));
  };

  // Initialize nodes data callbacks
  useEffect(() => {
    setNodes((nds) => 
      nds.map(node => ({
        ...node,
        data: {
          ...node.data,
          isStart: node.id === startNode,
          isTarget: node.id === targetNode,
          onDoubleClick: handleNodeDoubleClick,
          onDeleteNode: handleDeleteNode,
        }
      }))
    );
  }, [startNode, targetNode, handleNodeDoubleClick, handleDeleteNode, setNodes]);

  // Initialize edges data callbacks
  useEffect(() => {
    setEdges((eds) => 
      eds.map(edge => ({
        ...edge,
        data: {
          ...edge.data,
          onWeightChange: handleWeightChange,
        }
      }))
    );
  }, [handleWeightChange, setEdges]);

  const onConnectEdge = useCallback(
    (params) => {
      const newEdge = { 
        ...params, 
        id: `e-${params.source}-${params.target}`,
        type: 'custom',
        label: '1',
        data: {
          onWeightChange: handleWeightChange,
        }
      };
      setEdges((eds) => addEdge(newEdge, eds));
    },
    [setEdges, handleWeightChange]
  );

  const onPaneDoubleClick = useCallback(
    (e) => {
      if (reactFlowWrapper.current) {
        const bounds = reactFlowWrapper.current.getBoundingClientRect();
        const position = {
          x: e.clientX - bounds.left,
          y: e.clientY - bounds.top,
        };
        const id = uuidv4().substring(0, 4).toUpperCase();
        const newNode = {
          id,
          type: 'custom',
          position,
          data: { 
            label: id, 
            distance: Infinity, 
            onDoubleClick: handleNodeDoubleClick,
            onDeleteNode: handleDeleteNode
          },
        };
        setNodes((nds) => nds.concat(newNode));
      }
    },
    [setNodes, handleNodeDoubleClick, handleDeleteNode]
  );

  const onEdgeDoubleClick = useCallback((e, edge) => {
    setEdges(eds => eds.filter(ed => ed.id !== edge.id));
  }, [setEdges]);

  const resetGraph = useCallback(() => {
    setNodes(nds => nds.map(n => ({
      ...n,
      data: { ...n.data, distance: Infinity, isVisited: false, isPath: false }
    })));
    setEdges(eds => eds.map(e => ({
      ...e,
      className: ''
    })));
    setSteps([]);
    setPath([]);
    setLogs([]);
    setAnimationStep(0);
    setIsRunning(false);
  }, [setNodes, setEdges]);

  // WebSocket Live Mode effect
  useEffect(() => {
    if (!isLiveMode) {
      if (wsRef.current) wsRef.current.close();
      setConnectionStatus('Disconnected');
      return;
    }

    try {
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => setConnectionStatus('Connected');
      ws.onclose = () => setConnectionStatus('Disconnected');
      ws.onerror = () => setConnectionStatus('Error');

      ws.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          // OSPF Protocol Mock parsing
          if (data.type === 'ADD_NODE') {
            setNodes(nds => {
              if (nds.find(n => n.id === data.payload.id)) return nds;
              return nds.concat({
                id: data.payload.id,
                type: 'custom',
                position: { x: Math.random() * 400 + 100, y: Math.random() * 300 + 100 },
                data: { label: data.payload.label || data.payload.id, distance: Infinity }
              });
            });
            setLogs(prev => [...prev, { type: 'log-check', text: `Live: Discovered new node ${data.payload.id}` }]);
          } else if (data.type === 'UPDATE_EDGE') {
            setEdges(eds => {
               let exists = false;
               const newEds = eds.map(e => {
                  if ((e.source === data.payload.source && e.target === data.payload.target) || 
                      (e.source === data.payload.target && e.target === data.payload.source)) {
                     exists = true;
                     return { ...e, label: data.payload.weight.toString() };
                  }
                  return e;
               });
               if (!exists) {
                  return newEds.concat({
                     id: `e-${data.payload.source}-${data.payload.target}`,
                     source: data.payload.source,
                     target: data.payload.target,
                     type: 'custom',
                     label: data.payload.weight.toString()
                  });
               }
               return newEds;
            });
            setLogs(prev => [...prev, { type: 'log-update', text: `Live: Updated cost between ${data.payload.source} and ${data.payload.target} to ${data.payload.weight}` }]);
          }
        } catch (err) {
          console.error("WS Parse error", err);
        }
      };
    } catch(err) {
       setConnectionStatus('Invalid URL');
    }

    return () => {
      if (wsRef.current) wsRef.current.close();
    };
  }, [isLiveMode, wsUrl, setNodes, setEdges]);

  // Topology Hash to prevent infinite loops during instant auto-run
  const topologyHash = nodes.map(n=>n.id).join(',') + edges.map(e=>e.id+e.label).join(',') + startNode + targetNode;

  // Auto-run Instant Dijkstra when in Live Mode
  useEffect(() => {
    if (isLiveMode && startNode) {
       const result = runDijkstra(nodes, edges, startNode);
       let newPath = [];
       if (targetNode && result.previous[targetNode]) {
           newPath = getShortestPath(result.previous, targetNode);
       }
       
       setNodes(nds => nds.map(n => ({
          ...n,
          data: { 
             ...n.data, 
             distance: result.distances[n.id],
             isVisited: true,
             isPath: newPath.includes(n.id)
          }
       })));

       setEdges(eds => eds.map(e => {
            let isPathEdge = false;
            for (let i = 0; i < newPath.length - 1; i++) {
              if ((e.source === newPath[i] && e.target === newPath[i+1]) || 
                  (e.source === newPath[i+1] && e.target === newPath[i])) {
                isPathEdge = true;
                break;
              }
            }
            return { ...e, className: isPathEdge ? 'path' : '' };
       }));
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [topologyHash, isLiveMode]);

  const handleRunDijkstra = () => {
    if (!startNode) return alert("Please select a Start Node (Double click a node)");
    
    resetGraph();
    
    const result = runDijkstra(nodes, edges, startNode);
    setSteps(result.steps);
    
    if (targetNode && result.previous[targetNode]) {
       const sp = getShortestPath(result.previous, targetNode);
       setPath(sp);
    }
    
    setIsRunning(true);
    setLogs([{ type: 'log-visit', text: `Initialization: Started Dijkstra from node ${startNode}.` }]);
  };

  // Animation Loop for Manual Mode
  useEffect(() => {
    if (!isRunning || isLiveMode || steps.length === 0) return;

    if (animationStep < steps.length) {
      const step = steps[animationStep];
      const timer = setTimeout(() => {
        
        if (step.type === 'VISIT_NODE') {
          setNodes(nds => nds.map(n => {
             if (n.id === step.nodeId) {
               return { ...n, data: { ...n.data, isVisited: true, distance: step.distance }};
             }
             return n;
          }));
          setLogs(prev => [...prev, { type: 'log-visit', text: `Visited Node ${step.nodeId} (Shortest Distance: ${step.distance})` }]);
        } 
        else if (step.type === 'CHECK_EDGE') {
          setEdges(eds => eds.map(e => {
            if (e.id === step.edgeId || (e.source === step.source && e.target === step.target) || (e.source === step.target && e.target === step.source)) {
              return { ...e, className: 'visiting' };
            }
            return { ...e, className: e.className === 'visiting' ? '' : e.className };
          }));
          setLogs(prev => [...prev, { type: 'log-check', text: `Checking edge from ${step.source} to ${step.target}` }]);
        }
        else if (step.type === 'UPDATE_DISTANCE') {
          setNodes(nds => nds.map(n => {
            if (n.id === step.nodeId) {
              return { ...n, data: { ...n.data, distance: step.distance }};
            }
            return n;
          }));
          setLogs(prev => [...prev, { type: 'log-update', text: `Updated distance of ${step.nodeId} to ${step.distance} via ${step.previous}` }]);
        }

        setAnimationStep(prev => prev + 1);
      }, 500); 

      return () => clearTimeout(timer);
    } else {
      setIsRunning(false);
      setEdges(eds => eds.map(e => ({ ...e, className: '' })));
      
      if (path.length > 1) {
        setNodes(nds => nds.map(n => {
          if (path.includes(n.id)) {
            return { ...n, data: { ...n.data, isPath: true }};
          }
          return n;
        }));

        setEdges(eds => eds.map(e => {
          let isPathEdge = false;
          for (let i = 0; i < path.length - 1; i++) {
            if ((e.source === path[i] && e.target === path[i+1]) || 
                (e.source === path[i+1] && e.target === path[i])) {
              isPathEdge = true;
              break;
            }
          }
          if (isPathEdge) {
            return { ...e, className: 'path' };
          }
          return e;
        }));
        setLogs(prev => [...prev, { type: 'log-final', text: `Found shortest path: ${path.join(' ➔ ')}` }]);
      } else if (targetNode) {
        setLogs(prev => [...prev, { type: 'log-final', text: `No path found to Target Node ${targetNode}.` }]);
      } else {
        setLogs(prev => [...prev, { type: 'log-final', text: `Dijkstra completed. All reachable nodes visited.` }]);
      }
    }
  }, [isRunning, isLiveMode, animationStep, steps, path, setNodes, setEdges, targetNode]);

  useEffect(() => {
    if (logsEndRef.current) {
      logsEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [logs]);

  return (
    <div className="app-container">
      <div className="sidebar">
        <div>
          <h1><Network size={28} color="var(--primary)"/> AEGIS OSPF Viz</h1>
          <p>Real-time topology & pathfinding dashboard.</p>
        </div>

        <div className="glass-panel" style={{ border: isLiveMode ? '1px solid var(--accent)' : '' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
            <h2 style={{ margin: 0, color: isLiveMode ? 'var(--accent)' : '' }}>
              <Wifi size={16} style={{ verticalAlign: 'text-bottom' }}/> Live Data Mode
            </h2>
            <label className="switch">
              <input type="checkbox" checked={isLiveMode} onChange={(e) => setIsLiveMode(e.target.checked)} />
              <span className="slider round"></span>
            </label>
          </div>
          
          {isLiveMode && (
            <div style={{ marginTop: '12px' }}>
              <div className="input-group">
                <label>WebSocket Server URL</label>
                <input 
                  type="text" 
                  className="input-field" 
                  value={wsUrl}
                  onChange={(e) => setWsUrl(e.target.value)}
                />
              </div>
              <div style={{ fontSize: '12px', display: 'flex', alignItems: 'center', gap: '6px', color: connectionStatus === 'Connected' ? 'var(--accent)' : 'var(--text-muted)' }}>
                {connectionStatus === 'Connected' ? <Wifi size={14}/> : <WifiOff size={14}/>}
                Status: {connectionStatus}
              </div>
              <p style={{ fontSize: '11px', marginTop: '8px', color: 'var(--text-muted)' }}>
                Graph computes automatically on edge updates.
              </p>
            </div>
          )}
        </div>

        <div className="glass-panel">
          <h2>Graph Controls</h2>
          <button 
            className="btn btn-primary" 
            onClick={handleAddNodeBtn}
            disabled={isRunning || isLiveMode}
            style={{ marginBottom: '16px' }}
          >
            <Plus size={16} /> Add Node
          </button>

          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '16px', fontSize: '14px' }}>
             <div>
               <span style={{ color: 'var(--text-muted)' }}>Source: </span> 
               <span style={{ color: 'var(--accent)', fontWeight: 'bold' }}>{startNode || 'None'}</span>
             </div>
             <div>
               <span style={{ color: 'var(--text-muted)' }}>Target: </span> 
               <span style={{ color: 'var(--danger)', fontWeight: 'bold' }}>{targetNode || 'None'}</span>
             </div>
          </div>

          {!isLiveMode && (
            <>
              <button 
                className="btn btn-primary" 
                onClick={handleRunDijkstra} 
                disabled={isRunning || !startNode}
                style={{ marginBottom: '8px' }}
              >
                <Play size={16} /> {isRunning ? 'Running...' : 'Animate Path'}
              </button>
              <button 
                className="btn" 
                onClick={resetGraph} 
                disabled={isRunning}
              >
                <RotateCcw size={16} /> Reset
              </button>
            </>
          )}
        </div>
      </div>

      <div className="sidebar-right">
        <h2><List size={16} style={{ verticalAlign: 'text-bottom' }}/> Event Log</h2>
        <div style={{ flex: 1, overflowY: 'auto' }}>
          {logs.length === 0 && <p style={{ fontSize: '13px', fontStyle: 'italic', color: 'var(--text-muted)' }}>Events will appear here...</p>}
          {logs.map((log, i) => (
            <div key={i} className={`log-entry ${log.type}`}>
              {log.text}
            </div>
          ))}
          <div ref={logsEndRef} />
        </div>
      </div>

      <div style={{ flex: 1 }} ref={reactFlowWrapper}>
        <ReactFlow
          nodes={nodes}
          edges={edges}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          onConnect={onConnectEdge}
          onPaneDoubleClick={onPaneDoubleClick}
          onEdgeDoubleClick={onEdgeDoubleClick}
          nodeTypes={nodeTypes}
          edgeTypes={edgeTypes}
          fitView
          className="react-flow-custom"
        >
          <Background color="rgba(255,255,255,0.05)" gap={20} size={2} />
          <Controls style={{ display: 'flex', flexDirection: 'column', gap: '8px', background: 'var(--bg-panel)', border: '1px solid var(--border-color)', borderRadius: '8px', padding: '4px', marginBottom: '20px' }}/>
        </ReactFlow>
      </div>

      <div className="controls-hint">
        <div className="controls-hint-title">Quick Guide:</div>
        <p><span className="badge">Double Click Space</span> Add Node</p>
        <p><span className="badge">Click Node</span> Show Delete</p>
        <p><span className="badge">Double Click Node</span> Set Start / Target</p>
        <p><span className="badge">Click Edge Cost</span> Edit Cost</p>
      </div>
    </div>
  );
}
